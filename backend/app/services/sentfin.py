"""Optional local SEntFiN classifier for FinPilot's pinned FinBERT encoder."""

import hashlib
import json
from pathlib import Path

VERSION = "sentfin-v1"
HEAD_FILE = Path(__file__).with_name("sentfin-v1.json")
HEAD_SHA256 = "383070d42ff32605b6a170ceba8a9927861f31a88a658b731ff2a41be479de33"
LABELS = ["positive", "negative", "neutral"]


class SentfinClassifier:
    """Use the same CLS and masked mean features as the Colab run."""

    def __init__(self, model, revision: str):
        import torch

        raw = HEAD_FILE.read_bytes()
        if hashlib.sha256(raw).hexdigest() != HEAD_SHA256:
            raise ValueError("SEntFiN classifier checksum mismatch")
        head = json.loads(raw)
        labels = [model.config.id2label[i].lower() for i in range(3)]
        if (head["revision"] != revision or head["version"] != VERSION
                or head["labels"] != LABELS or labels != LABELS):
            raise ValueError("SEntFiN classifier and encoder are incompatible")
        self.config = model.config
        self.encoder = model.bert
        self.weight = torch.tensor(head["weight"], dtype=torch.float32)
        self.bias = torch.tensor(head["bias"], dtype=torch.float32)
        if self.weight.shape != (3, 2 * self.config.hidden_size) or self.bias.shape != (3,):
            raise ValueError("Invalid SEntFiN classifier shape")

    def __call__(self, **encoded):
        import torch
        from transformers.modeling_outputs import SequenceClassifierOutput

        hidden = self.encoder(**encoded).last_hidden_state
        mask = encoded["attention_mask"].unsqueeze(-1)
        mean = (hidden * mask).sum(1) / mask.sum(1)
        features = torch.cat([hidden[:, 0], mean], dim=1)
        logits = torch.nn.functional.linear(features, self.weight, self.bias)
        return SequenceClassifierOutput(logits=logits)
