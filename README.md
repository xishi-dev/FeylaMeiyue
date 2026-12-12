# Feyla · หอเหมยจันทร์

A personal profile site for Feyla, redesigned in a Chinese theme.
The visitor walks through a moon gate into the Plum-Moon Pavilion (梅月阁), and each scroll of her record opens as a chapter: names, record, favourite food, cats, hidden nature, the sealed heart, and her contact channels.
The heavenly book (天书) talks back through framed windows, the way the ORV site's system does.

## Run locally

```bash
npx http-server . -p 5174 -c-1
```

Then open http://localhost:5174.

## How it is built

- Plain HTML, CSS and JavaScript, no build step, the same structure as *The Reader's Viewpoint*
- [GSAP](https://gsap.com/) + ScrollTrigger for the timeline and pinned scroll scenes, [Lenis](https://lenis.darkroom.engineering/) for smooth scrolling
- Three dyes in the HUD: 紫 imperial purple (default), 翠 jade green, 朱 cinnabar red; one accent drives every colour and the choice is remembered per browser
- The landscape behind the moon gate (karst peaks, mist, pagoda, moon) is painted on a canvas from a fixed seed, and repainted on resize or a new dye
- The plum branch, the twelve double-hour (十二时辰) clock, the cats and the palace door are drawn in SVG; plum petals fall on a global canvas
- UI sounds are synthesized with Web Audio (`js/sound.js`) on a pentatonic scale: guzheng plucks, woodblock, temple bells, a gong; the soundtrack runs through a lowpass filter for muffled moments, with a volume control in the HUD
- Chinese glyphs use Ma Shan Zheng, loaded with a `text=` subset so only the characters on the page are downloaded. If you add new Chinese characters, add them to that link in `index.html`

## Credits

Soundtrack: "Muse" by Isabel LaRosa, belongs to its rights holders.
