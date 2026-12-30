# Words and Pictures (もじとえ, word-picture-match)

Match pictures with their names in hiragana. An educational game for ages 4 and up; made for children who are starting to learn hiragana, with spoken instructions.

*[日本語の README](README.md)*

▶ [Play](https://ankardo.com/play/word-picture-match/) (tablet, phone in landscape, or PC; free, with no ads or sign-up; in Japanese)

<img src="https://ankardo.com/screenshots/word-picture-match/01.png" width="480" alt="Words and Pictures">

## How to play

- Questions are spoken aloud: look at the picture and touch its name in hiragana
- Some questions work the other way: read the hiragana and pick the picture
- Tap the speaker button to hear it again
- Press and hold the top-left button to go back to the start screen

## Development

Built from the template and assets shared by the educational games on [Ankardo](https://github.com/akabee0161/ankardo), in TypeScript with Vite.

```bash
npx npm@10 ci   # install with npm 10, the version CI uses
npm run dev     # development server
npm test        # tests
npm run build   # type check and build
```

| Path | Contents |
|---|---|
| `src/game/` | The gameplay of this game |
| `src/common/` | Code shared by the educational games (sound, screens, long press), copied from the template |
| `public/chiiku/` | Shared pictures and voices, copied from ankardo; not edited here |

GitHub Actions publishes a preview when changes are merged to `develop`, and the live version when they are merged to `main`.

## Documentation (in Japanese)

- [Development guide](docs/development.md): how it is built, and things to watch out for

## License and credits

- Voices: VOICEVOX:ずんだもん (Zundamon)
- Sources and terms of the assets: [`public/chiiku/CREDITS.md`](public/chiiku/CREDITS.md) (in Japanese)
