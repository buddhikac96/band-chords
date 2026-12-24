# Band Chords (demo)

The lead picks songs on a tablet and every member's phone follows.

- `lead.html`: chords on the left, search and queue on the right
- `member.html#CODE`: full-screen chords, opened from the lead's QR code

This is the online test build. The lead's browser holds the song and queue and
sends them to members through two free public MQTT brokers, encrypted with a key
derived from the room code. It needs internet, but members can be on any network.

The band's song book is `songs.enc`, encrypted; the lead opens a private link that
carries the key. Without it the app shows placeholder sheets. The lead can also
load a book from a file (Members > Import songs). Ready-made queues (Sessions) are in `sets.enc`, encrypted with the same key.

Libraries in `vendor/`: MQTT.js and qrcode-generator, both MIT.

## Transpose

The lead's `-` and `+` buttons move the current song by one semitone, and `Original` goes back. Members get the
moved chords at once. The key is remembered per song on the lead's device; the song book itself does not change.
