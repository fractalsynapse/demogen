# Verification

Run `node tests/install.mjs --desktop` at the workspace root. Load the script, create a player and wait for loadedmetadata before seeking.

Removing the element pauses playback and revokes blobs. Handle error events and verify byte ranges, manifest paths and codecs.
