# 第三方素材與授權

這裡列出作品裡用到的別人的東西。其著作權歸原權利人所有，並依各自的授權條款使用，不受這個作品的使用條款限制。沒有列在這裡的畫面、教具、教學內容和程式是這個作品的原創內容，見LICENSE.txt。

| 用在哪裡 | 名稱 | 作者 | 授權 | 改了什麼 |
|---|---|---|---|---|
| 主機板的3D模型（`scene/assets/`） | [MotherBoard + Components](https://sketchfab.com/3d-models/motherboard-components-3bc94057328243d4b341a55f59160f8a) | [Daniel Cardona](https://sketchfab.com/DanielCardonaArt) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 清掉廠牌字樣，拿掉裝甲、燈條和擴充插槽，線路貼圖重畫，CPU、記憶體、SSD和散熱片換成自己做的模型，CPU和扣具放大，材質和光影重做 |
| CPU的照片（`task1/cpu.webp`），還有`about/`、`docs/`裡拍得到主機板的圖 | 從上面那個場景拍的 | 同上 | CC BY 4.0 | 同上 |
| 按鈕和工作的圖示（`shared/icons.js`） | [Lucide 1.96.0](https://lucide.dev) | Lucide Icons and Contributors，部分來自Feather（Cole Bemis） | ISC，部分MIT | 把每個圖示的形狀合成一條路徑，外形沒有改 |
| 操作音效（`shared/sounds.js`） | [Interface Sounds 1.0](https://kenney.nl/assets/interface-sounds) | Kenney | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 挑7個，剪短、轉成22kHz單聲道 |
| 網頁文字（`shared/fonts/`） | [IBM Plex Sans TC 1.1.1](https://github.com/IBM/plex) | IBM Corp. | SIL Open Font License 1.1，全文在`shared/fonts/OFL.txt` | 只留用到的字。Plex是保留名稱，所以改名為Backstage TC |
| 零件和鍵帽上的字 | Inter | The Inter Project Authors | SIL Open Font License 1.1 | 只有印在模型上的字，沒有附字體檔 |
| 3D畫面（`scene/scene.bundle.js`） | [three.js r188](https://threejs.org) | three.js authors | MIT | 沒有改，和自己的程式打包在一起 |
| 讀取壓縮過的模型（`scene/scene.bundle.js`） | [meshoptimizer](https://github.com/zeux/meshoptimizer) | Arseny Kapoulkine | MIT | 沒有改，用three.js附的版本 |

## 只參考想法，沒有使用程式、圖片或模型

| 名稱 | 參考什麼 |
|---|---|
| [NITK OS Simulator v2](https://github.com/RVBilimagga/OS-simulator-v2) | 有哪些主題。沒有授權檔 |
| [The Deadlock Empire](https://deadlockempire.github.io/) | 讓使用者自己決定輪到誰。GPL-2.0 |
| [Gaming computer](https://sketchfab.com/3d-models/gaming-computer-7cf383ddfe9047f89435b4fc2a6e1053)（Carnars，CC BY 4.0） | 機殼比例和水冷怎麼接 |
| [Gaming Desktop PC](https://sketchfab.com/3d-models/gaming-desktop-pc-d1d8282c9916438091f11aeb28787b66)（[Yolala3D](https://sketchfab.com/Yolala3d)，CC BY 4.0） | 桌機裡面有哪些東西、大概放在哪裡 |
| [OSTEP的模擬程式](https://github.com/remzi-arpacidusseau/ostep-homework) | 拿它的程式在自己電腦上算，核對排程和頁面置換的答案。沒有授權檔，所以沒有放進來 |

## 授權全文

### three.js

```
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### meshoptimizer

```
MIT License

Copyright (c) 2016-2026 Arseny Kapoulkine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Lucide

```
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
