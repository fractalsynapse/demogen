# Capture runtime

The container reads one versioned JSON request from stdin. Build the [desktop image](../../README.md) and exercise it through the host CLI. Only mount a dedicated run directory at /work. See the [protocol and isolation notes](../../docs/architecture.md).

The runtime assembles desktop, dialog, browser, authentication, capture and interaction providers for a scene. It assembles the renderer alone for a video request. Step events identify the active gesture. A done event indicates successful completion. Treat a nonzero exit, error event or missing done event as failure. The ephemeral container owns its private display, user profile, downloads and child processes.
