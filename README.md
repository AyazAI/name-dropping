# Name Dropping

**Grow a tree that looks like any other, until one minute of the day when its shadow spells your name.**

![A cherry tree grows in a meadow. The sun moves, its shadow slides over the grass as a shapeless patch, and at 3:49 pm the patch turns into the word MAYA. Minutes later it is a patch again.](demo.gif)

[Grow yours](https://ayazai.github.io/name-dropping/), or download this repository and open `index.html`. It runs in your browser with no server and no API key, and your name stays on your device unless you share the link.

- Type a name (up to 12 characters), then pick a tree, a city and a date.
- Drag the slider to move the sun, and drag the picture to walk around the tree.
- Save a picture, or copy a link that grows the same tree for someone else. A birthday works well.

The sun follows its real path for that city and date, so the minute on the plate is when the real sun would stand in the right place. It isn't exactly once a year: the sun passes close to the same spot on nearby days and again on the other side of the solstice. The plate tells you on how many days.

**This is geometry, not AI.** Nothing here is trained.

## How it works

1. **Every leaf gets a spot in a letter.** Draw a line from that spot towards the sun. A leaf anywhere on that line shades exactly that spot.
2. **The free choice makes the tree.** Since a leaf can sit near or far along its line, the leaves are spread out so that the crown is round and deep, not a flat sign. That depth is also why the word falls apart when the sun moves: near and far leaves shift by different amounts.
3. **The branches have to hide too.** Limbs are found with Dijkstra's shortest path algorithm in 3D. Wood that would shade the grass between letters costs 23 times as much, so limbs run behind the strokes and cross each gap once, where it's cheapest. Branch thickness follows the number of twigs carried.
4. **The sun has to be the right height.** A low sun stretches a tall tree into a long word, so longer names get a time closer to sunrise or sunset.
5. **The shadow is as soft as a real one.** The sun is half a degree wide, which blurs shadows that fall far away. The page draws the shadow from 32 points spread over the sun and averages them. You can turn that off.

## Can you really read it?

I gave the shadows, seen from straight above and without the trunk's part, to the text reader Tesseract. It got 60 common names and wasn't told what to expect.

| When | Names read exactly | Letters right |
| --- | --- | --- |
| The letters as printed, for comparison | 60 of 60 | 100% |
| Tree's shadow at the minute | 48 of 60 | 95% |
| 10 minutes earlier | 39 of 60 | 86% |
| 20 minutes earlier | 17 of 60 | 60% |
| 30 minutes earlier | 0 of 60 | 14% |
| An hour earlier | 0 of 60 | 2% |

These are for Karachi on 23 December with crisp shadows. With the soft shadow, 12 of the names gave 8 exact and 88% of letters.

Most misses are one letter, usually where a branch joins two letters. "Readable for about N minutes" on the plate is an estimate: it is the time during which the leaves' shadows stray less than a fifth of a stroke from their letters, on average.

## Limits

- Nobody has grown this tree. It only exists on the screen, with flat ground and no wind.
- Long names give a blurrier shadow, because the last letters fall far from the tree.
- Where the winter sun stays very low, trees come out small with a long shadow. If it hardly rises, the page asks for another date.
- Other alphabets use your device's own font. Joined scripts such as Urdu and Arabic work, but thin dots can get lost.
- The sun's position is good to about 0.1°. It ignores hills and the bending of light near the horizon.
- Tested in Chrome only, at desktop and phone sizes.

## Related work

- [name2tree](https://github.com/pearmini/name2tree) also turns a name into a tree. It uses the digits of the letters' codes as branches, so the tree is a signature and isn't meant to be read.
- [Shadow art](https://github.com/pklall/shadow-art) and [digital sundials](https://www.engadget.com/2015/12/31/digital-sundial/) make shapes or numbers from shadows, and the artist [Kumi Yamashita](https://www.designboom.com/art/kumi-yamashita-interview-03-05-2015/) is known for figures made of shadow.

## Build and test

```
npm install
npm run build    # writes index.html
npm test         # sun, tree and shadow geometry
npm run read     # the reading test above (needs Chrome, takes a few minutes)
```

`src/tree.js` grows the tree, `src/sun.js` finds the sun, `src/scene.js` draws, `src/page.js` is the page. Uses [three.js](https://threejs.org) (MIT) and the fonts Fredoka and Rokkitt (OFL).

MIT licence.
