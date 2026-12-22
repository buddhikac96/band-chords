// Placeholder sheets only: this site is public, so real lyrics are never committed.
// The lead imports the real songs, which stay on the lead's own device.
(function () {
  const chords = { G: ['G', 'Em', 'C', 'D'], D: ['D', 'Bm', 'G', 'A'], C: ['C', 'Am', 'F', 'G'], A: ['A', 'F#m', 'D', 'E'] };
  const titles = [['Udumbara', 'G'], ['Numbe suwanda pirunu', 'D'], ['Oba themei kiya', 'D'], ['Tharu rana ridi', 'D'], ['Sihina malehi nurawe', 'G'], ['Konda kirilliye', 'G'], ['Rosa thol simbimi', 'C'], ['Sudu paravi rana', 'A'], ['Mage punchi kumari', 'A'], ['Athugala', 'G'], ['Oba gawa mama innemi', 'G'], ['Me nihanda bawa', 'G'], ['Sudu rala gal kul matha', 'C']];
  window.SAMPLE_SONGS = titles.map(([title, key]) => {
    const [a, b, c, d] = chords[key], p = s => s.padEnd(15);
    const verse = n => `[${n}]\n${p(a)}${b}\nSample words for the first line\n${p(c)}${d}\nSample words for the second line\n${p(a)}${c}\nSample words for the third line\n${p(d)}${a}\nSample words for the last line`;
    return { title, key, text: `[Intro]\n| ${a} | ${b} | ${c} | ${d} |\n\n${verse('Chorus')}\n\n${verse('Verse 1')}\n\n${verse('Verse 2')}` };
  });
})();
