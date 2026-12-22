# ONNX Runtime JNI resolves tensor classes, constructors and fields by name.
# Removing unused-looking bindings aborts the process during OrtSession.run.
-keep class ai.onnxruntime.** { *; }
