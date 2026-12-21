"""Low-memory CPU inference for the pinned ProsusAI BERT sequence classifier."""

import json
from pathlib import Path

import numpy as np
from safetensors import safe_open
from scipy.special import ndtr, softmax
from tokenizers import BertWordPieceTokenizer


class FinBertCPU:
    """Stream weights by layer. Pack independent headlines without padding."""

    def __init__(self, directory: Path):
        config = json.loads((directory / "config.json").read_text(encoding="utf8"))
        if (config["model_type"], config["hidden_act"], config["position_embedding_type"]) != (
            "bert", "gelu", "absolute"
        ):
            raise ValueError("Unsupported FinBERT architecture")
        self.labels = [config["id2label"][str(i)].lower() for i in range(3)]
        self.layers = config["num_hidden_layers"]
        self.heads = config["num_attention_heads"]
        self.eps = config["layer_norm_eps"]
        self.tokenizer = BertWordPieceTokenizer(str(directory / "vocab.txt"), lowercase=True)
        self.tokenizer.enable_truncation(max_length=512)
        self.path = directory / "model.safetensors"

    def predict(self, texts):
        # Bound activation memory even if every title reaches the token limit.
        batch, size, results = [], 0, []
        with safe_open(self.path, framework="np") as weights:
            for text in texts:
                ids = self.tokenizer.encode(text).ids
                if size + len(ids) > 512:
                    results.extend(self._forward(weights, batch))
                    batch, size = [], 0
                batch.append(ids)
                size += len(ids)
            if batch:
                results.extend(self._forward(weights, batch))
        return results

    def _forward(self, weights, batch):
        tensor = weights.get_tensor

        def dense(x, name):
            return x @ tensor(name + ".weight").T + tensor(name + ".bias")

        def norm(x, name):
            centered = x - x.mean(axis=-1, keepdims=True)
            scale = np.sqrt(np.mean(centered ** 2, axis=-1, keepdims=True) + self.eps)
            return centered / scale * tensor(name + ".weight") + tensor(name + ".bias")

        emb = "bert.embeddings."
        offsets = np.cumsum([0] + [len(ids) for ids in batch])
        positions = np.concatenate([np.arange(len(ids)) for ids in batch])
        # Slice only the vocabulary rows actually used by this batch.
        vocab = weights.get_slice(emb + "word_embeddings.weight")
        ids, inverse = np.unique(np.concatenate(batch), return_inverse=True)
        x = np.vstack([vocab[int(i):int(i) + 1] for i in ids])[inverse]
        x += tensor(emb + "token_type_embeddings.weight")[0]
        x += tensor(emb + "position_embeddings.weight")[positions]
        x = norm(x, emb + "LayerNorm")
        for index in range(self.layers):
            layer = f"bert.encoder.layer.{index}."
            att = layer + "attention."
            q, k, v = [
                dense(x, att + "self." + key).reshape(len(x), self.heads, -1)
                for key in ("query", "key", "value")
            ]
            context = np.empty_like(q)
            # No attention can cross a headline boundary.
            for a, b in zip(offsets, offsets[1:]):
                scores = q[a:b].transpose(1, 0, 2) @ k[a:b].transpose(1, 2, 0)
                scores /= q.shape[-1] ** 0.5
                values = softmax(scores, axis=-1) @ v[a:b].transpose(1, 0, 2)
                context[a:b] = values.transpose(1, 0, 2)
            x = norm(x + dense(context.reshape(x.shape), att + "output.dense"), att + "output.LayerNorm")
            hidden = dense(x, layer + "intermediate.dense")
            hidden *= ndtr(hidden)  # exact GELU
            x = norm(x + dense(hidden, layer + "output.dense"), layer + "output.LayerNorm")
        pooled = np.tanh(dense(x[offsets[:-1]], "bert.pooler.dense"))
        probabilities = softmax(dense(pooled, "classifier"), axis=-1)
        return [dict(zip(self.labels, row)) for row in probabilities.tolist()]
