# Band Chords (demo)

The lead picks songs on a tablet and every member's phone follows.

- `lead.html`: chords on the left, search and queue on the right
- `member.html#CODE`: full-screen chords, opened from the lead's QR code

This is the online test build. The lead's browser holds the song and queue and
sends them to members through two free public MQTT brokers, encrypted with a key
derived from the room code. It needs internet, but members can be on any network.

Only placeholder sheets are in this repository. Real songs are imported on the
lead's device (Members > Import songs) and stay there, apart from the current
song, which is sent to connected members.

Libraries in `vendor/`: MQTT.js and qrcode-generator, both MIT.
