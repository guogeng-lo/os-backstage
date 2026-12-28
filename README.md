# OS：幕後

打開一台電腦，自己決定先做誰、怎麼一起算、記憶體滿了要搬走誰、影片要先存多少才不會轉圈圈。分成CPU排程、程序同步、頁面置換、影片緩衝四個主題，另外多做了一站死結。

因為自己在學作業系統時，光看文字和圖表，很難想像電腦裡到底發生了什麼，所以想試著把這些過程做成可以親手操作的模擬器。

**線上操作：<https://guogeng-lo.github.io/os-backstage/>**

網站上是1.0.0版。這裡多了第4站「影片轉圈圈」，是還在做的下一版，還沒有放上網站，下載之後打開`index.html`就能玩。每一版改了什麼、為什麼改，寫在[CHANGELOG.md](CHANGELOG.md)。

不用安裝，用瀏覽器打開就可以。下載整個專案之後直接點`index.html`也能執行，沒有網路也可以。

![首頁](docs/home.webp)

| 主題 | 教學（3D，一步一步玩） | 自由實驗（自己出題） |
|---|---|---|
| 1 CPU排程 | [誰先執行？](https://guogeng-lo.github.io/os-backstage/?station=cpu) | [task1](https://guogeng-lo.github.io/os-backstage/task1/) |
| 2 程序同步 | [為什麼少算了一次？](https://guogeng-lo.github.io/os-backstage/?station=sync) | [task2](https://guogeng-lo.github.io/os-backstage/task2/) |
| 延伸：死結 | [兩個人互相等](https://guogeng-lo.github.io/os-backstage/?station=lock) | [task2的延伸](https://guogeng-lo.github.io/os-backstage/task2/deadlock.html) |
| 3 頁面置換 | [記憶體滿了怎麼辦？](https://guogeng-lo.github.io/os-backstage/?station=page) | [task3](https://guogeng-lo.github.io/os-backstage/task3/) |
| 4 影片緩衝（還沒放上網站） | 影片為什麼轉圈圈？ | [task4](task4/index.html) |

## 已實作功能

**CPU排程**

- 1到8個工作，Arrival Time和Burst Time都可以自己改
- FCFS、SJF（不可搶先）、RR，RR的Quantum可以調；另外還有SRTF和「我自己排」
- Gantt Chart、每個工作的完成時間、周轉時間、等待時間、回應時間，平均Waiting Time會列出算式
- 同一題可以同時跑兩種排法，上下對照

**程序同步**

- 2到4個Thread共用一個計數器，每按一次只做LOAD、ADD、STORE其中一步，順序完全自己決定
- 隨時看得到計數器現在是多少，還有每個Thread暫存器裡的數字
- 沒有鎖、Mutex兩種模式，另外可以試只鎖讀取、只鎖寫回，看為什麼這樣還是會錯
- 每一步都留紀錄，點哪一步就回到哪一步；做完可以用一樣的順序換成有鎖再跑一次

**延伸：死結（Deadlock）**

- 兩個Thread各要拿兩把鎖，自己點輪到誰，可以真的把他們弄到互相等、誰都動不了
- 自由實驗可以改成2到4個Thread，每個人先拿哪一把可以對調
- 六種規定可以比較：沒有規定、都先拿號碼小的、兩把一次拿齊、拿不到就先放回去、給之前先算（銀行家演算法的想法）、卡住了再退回
- 畫出每把鎖在誰手上、誰在等哪一把，等成一圈會標出來
- 說明鎖為什麼通常不能硬搶，也看得到兩個人一直互相讓、都在動卻沒人做完的活鎖（Livelock）

**頁面置換**

- Reference String自己輸入（最多40個），Frame數1到10
- FIFO、LRU，另外有CLOCK、OPT和「我自己選」
- 每次存取之後每一格裡是什麼、Hit還是Fault、搬走了誰，都列在表格裡
- 可以按一下就出一題FIFO和LRU結果不同的，也可以看Frame從1格加到7格，Fault怎麼變

**影片緩衝（Producer-Consumer、Semaphore）**

- 自己當下載，也自己當播放，把暫存區弄到空、弄到滿，看是誰要等
- 自己決定先存幾秒才開始播，存太少會轉圈，存太久位子滿了，網路通的那一秒也會浪費掉
- 空位牌和片段牌可以一張一張拿、放、翻面交給對方。牌拿光就停下來等，對方一交牌就醒，最後才說這叫Semaphore
- 換成一次斷5秒的網路、換成沒有斷但是很慢的網路，看3個、6個、12個位子有沒有差
- 自由實驗可以自己決定哪幾秒斷線（最多20秒）、每段要下載幾秒（1到5秒）、影片幾段、幾個位子、先存幾秒，兩組設定上下對照，還能看1到12個位子各會怎樣

## 操作方式

**教學**：首頁按「打開主機」，先認識電腦，再從第1站玩到第4站。橘色按鈕是下一步，說明卡上的箭頭或鍵盤的左右鍵可以往前往後。動畫在跑的時候，說明卡只會寫要看哪裡，停下來才解釋。沒看清楚可以按「重播」，中間也可以暫停，不想等就按「跳過動畫」。要拖曳的地方都可以改用點的。

上面的數字是章節，1+和2+是延伸，想先看哪一個都可以。每一站會記得走到哪裡，跳去別站或自由實驗之後，用左邊的箭頭、左上角的「回到第1站」或瀏覽器的上一頁都回得來，自己排過的答案也還在。

**自由實驗**：首頁下面的「自己出題」、右上角的「自由實驗」，或是直接打開上面表格裡的頁面。

1. 左邊改題目，也可以挑現成的題目
2. 選規則，想比較就按圖下面的比較按鈕，或在左邊再選一種
3. 右邊按播放，或是按上一步、下一步慢慢看；空白鍵是播放和暫停，左右鍵是上一步和下一步

題目會寫在網址裡，把網址複製給別人，打開就是同一題。

| CPU排程 | 程序同步 | 頁面置換 |
|---|---|---|
| ![CPU排程的自由實驗](docs/task1.webp) | ![程序同步的自由實驗](docs/task2.webp) | ![頁面置換的自由實驗](docs/task3.webp) |

## 創意設計

很多模擬器是先選演算法，再看結果，學過的人用起來很方便。不過沒學過的人可能連FCFS是什麼都還不知道，所以這裡試著把順序倒過來：**先遇到問題，自己做決定，看到後果，最後才說這件事叫什麼名字。**

- **每個主題都在同一台電腦裡**：首頁的主機真的可以打開，先看過CPU、記憶體、SSD放在哪裡、做什麼，後面幾站才接得起來。第4站從螢幕上那支停住的影片開始
- **看不到的東西變成拿得到的東西**：工作是排隊的方塊，鎖是一把鑰匙，一張照片切成四塊放進記憶體
- **先問要看什麼，看完才解釋**：動畫播放前先丟一個問題，例如哪個數字會先變；播放的時候只在教具旁邊寫短短幾個字，停下來才說明，眼睛不用同時顧兩邊
- **做錯可以倒帶**：第2站少算一次之後，可以一步一步往回退，找出是哪一步開始就錯了
- **拿自己的答案來比**：自己排的順序、自己選的搬法會留著，最後是跟FCFS、SJF、FIFO、LRU比，不是看示範
- **解決一個問題，再問下一個**：第2站用一把鑰匙解決了少算的問題，延伸那一站接著問，如果要兩把呢？讓人先把兩邊弄卡住，再試四個辦法，看哪些能讓人繼續做，哪些又會帶來新的問題，最後才說死結的四個條件
- **結果跟想的不一樣的地方會停下來講**：只改最後一個數字，FIFO和LRU就換邊贏；記憶體多給一格，反而多拿一次

![第2站：兩個人都抄走了0](docs/sync.webp)

![延伸：A和B各拿走一把鑰匙，互相等對方](docs/deadlock.webp)

![第3站：記憶體滿了，要搬走誰](docs/page.webp)

3D電腦怎麼做的、早期版本長什麼樣子，放在首頁下面的[幕後製作](https://guogeng-lo.github.io/os-backstage/?about=making)，裡面的主機可以拆開來看。

## 跟真的系統不一樣的地方

為了看得懂，這裡簡化了很多，真的作業系統複雜得多：

- 只有一個CPU核心，工作不用等檔案或網路。換工作（Context Switch）預設不花時間，可以在自由實驗的「更多設定」調
- SJF和SRTF假設一開始就知道每個工作要做多久，真的系統事先不會知道，只能用以前的紀錄去猜
- 計數器加1固定拆成讀取、加1、寫回三步，真的會拆成幾個指令要看CPU和編譯器
- 拿不到鎖的人在這裡會排隊，還鎖時直接交給下一個。真的Mutex也有不排隊、一直回頭檢查的做法，叫忙碌等待（Busy Waiting）
- LRU把每次用到的時間都記下來，真的系統這樣做太花時間，常用CLOCK這類接近的做法
- 頁面置換只算去SSD拿的次數，假設資料都沒有改過，搬走的時候不用先寫回去
- 影片緩衝固定1秒播1段，下載每段花的時間也都一樣。每一秒先看要不要播、再看能不能下載，這一秒下載好的下一秒才能播。真的影片每一段大小不一樣，播放器也會看網路快慢調整畫質
- 第4站的牌是拿來看的，真的Semaphore是兩個數字，沒有東西飛來飛去。被叫醒之後還要再排隊等CPU，這裡省略了
- 第4站只有一個在放、一個在拿，位置分開，數量有Semaphore管，所以沒有另外加鎖。真的寫程式還要看資料怎麼存，不能只數有幾個人；好幾個同時要放或同時要拿的時候就要加鎖

如果有哪裡講錯，歡迎開[Issue](https://github.com/guogeng-lo/os-backstage/issues)跟我說。

## 測試紀錄

點參數就會打開同一題，可以直接核對。

**CPU排程**，工作寫成（Arrival, Burst）

| 參數 | 預期結果 | 實際結果 | 說明 |
|---|---|---|---|
| [(0,24)(0,3)(0,3)，FCFS](https://guogeng-lo.github.io/os-backstage/task1/?jobs=0-24,0-3,0-3&algo=FCFS) | 各等0、24、27，平均17 | 平均17 | 最長的剛好排第一個，後面兩個都要等它，這叫護衛效應（Convoy Effect） |
| [同一題，SJF](https://guogeng-lo.github.io/os-backstage/task1/?jobs=0-24,0-3,0-3&algo=SJF) | 各等6、0、3，平均3 | 平均3 | 只是把短的放前面，平均就少14秒 |
| [同一題，RR，Quantum=4](https://guogeng-lo.github.io/os-backstage/task1/?jobs=0-24,0-3,0-3&algo=RR&q=4) | 各等6、4、7，平均5.67 | 平均5.67 | 第一個工作做4秒就要讓給後面的 |
| [(0,8)(1,4)(2,9)(3,5)，SJF](https://guogeng-lo.github.io/os-backstage/task1/?jobs=0-8,1-4,2-9,3-5&algo=SJF) | 順序P1、P2、P4、P3，平均7.75 | 平均7.75 | 不可搶先，所以P1先開始就會做完，之後才從到了的裡面挑最短的 |

**程序同步**，兩個Thread各加一次，應該要是2

| 參數 | 預期結果 | 實際結果 | 說明 |
|---|---|---|---|
| [沒有鎖，A、B輪流一人一步](https://guogeng-lo.github.io/os-backstage/task2/?mode=none&n=2&loops=1&order=121212) | 0→1 | 計數器1 | A還沒寫回，B就先讀到0，兩個人都寫回1，這就是Lost Update |
| [Mutex，A先拿到鎖](https://guogeng-lo.github.io/os-backstage/task2/?mode=mutex&n=2&loops=1&order=1121112222) | 0→2 | 計數器2 | B也要拿鎖的時候只能等，等A寫回、還鎖之後才讀，讀到的就是1 |
| [沒有鎖，A做完才換B](https://guogeng-lo.github.io/os-backstage/task2/?mode=none&n=2&loops=1&order=111222) | 0→2 | 計數器2 | 沒有鎖也可能剛好對，所以跑一次沒錯不代表程式沒問題 |

**延伸：死結**，每個Thread都要拿到兩把鎖才能做事

| 參數 | 預期結果 | 實際結果 | 說明 |
|---|---|---|---|
| [沒有規定，A、B輪流一人一步](https://guogeng-lo.github.io/os-backstage/task2/deadlock.html?rule=own&n=2&flip=00&order=1212) | 卡住 | 死結 | A拿著1號鎖等2號，B拿著2號鎖等1號，剛好圍成一圈 |
| [一樣輪流，規定都先拿1號](https://guogeng-lo.github.io/os-backstage/task2/deadlock.html?rule=same&n=2&flip=00&order=121122) | 都做完 | 都做完 | B一開始就拿不到1號，空手等，不會擋到A |
| [4個Thread，只把D的順序對調](https://guogeng-lo.github.io/os-backstage/task2/deadlock.html?rule=own&n=4&flip=0001&order=123433221144) | 都做完 | 都做完 | 一個人的方向不一樣就圍不成一圈，不對調的話，每個人先拿一把就會卡住 |

**頁面置換**

| 參數 | 預期結果 | 實際結果 | 說明 |
|---|---|---|---|
| [1 2 1 3 4 1，3格](https://guogeng-lo.github.io/os-backstage/task3/?ref=1-2-1-3-4-1&frames=3&algo=FIFO&vs=LRU) | FIFO 5次，LRU 4次 | 5次，4次 | 要放4的時候，FIFO搬走最早進來的1，LRU搬走最久沒用的2，結果最後又要看1 |
| [1 2 1 3 4 2，3格](https://guogeng-lo.github.io/os-backstage/task3/?ref=1-2-1-3-4-2&frames=3&algo=FIFO&vs=LRU) | FIFO 4次，LRU 5次 | 4次，5次 | 只把最後一個換成2，就變成FIFO比較少，LRU不是每次都贏 |
| [7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1，3格](https://guogeng-lo.github.io/os-backstage/task3/?ref=7-0-1-2-0-3-0-4-2-3-0-3-2-1-2-0-1-7-0-1&frames=3&algo=FIFO&vs=LRU) | FIFO 15次，LRU 12次 | 15次，12次 | 長一點的題目，LRU少3次 |
| [1 2 3 4 1 2 5 1 2 3 4 5，4格](https://guogeng-lo.github.io/os-backstage/task3/?ref=1-2-3-4-1-2-5-1-2-3-4-5&frames=4&algo=FIFO&curve) | FIFO 3格9次，4格10次 | 9次，10次 | 多給一格反而多拿一次，這叫Belady's anomaly |

**影片緩衝**，影片10段，1是網路通、0是斷線，沒有特別寫的都是每段下載1秒

| 參數 | 預期結果 | 實際結果 | 說明 |
|---|---|---|---|
| [3個位子，先存1秒](task4/index.html?net=11011111100110&total=10&slots=3&start=1) | 途中轉圈2次、等3秒，第14秒播完 | 2次、3秒，第14秒 | 按下去就播，兩次都是斷線以後存的不夠 |
| [同一段網路，先存4秒和先存5秒](task4/index.html?net=11011111100110&total=10&slots=3&start=4&vs=3-5) | 0次、第14秒；1次、第16秒 | 0次、第14秒；1次、第16秒 | 第5秒網路是通的，可是3個位子都滿了，少下載1段 |
| [一次斷5秒，3個位子和6個位子](task4/index.html?net=111111000001111&total=10&slots=3&start=3&vs=6-6) | 等3秒；不用等，都是第16秒 | 等3秒；不用等，都是第16秒 | 斷線的時候要播掉5段，3個位子存不下 |
| [網路很慢，每段要下載2秒，3個位子和12個位子](task4/index.html?net=1&total=10&slots=3&start=2&each=2&vs=12-2) | 都是等9秒，第21秒 | 都是等9秒，第21秒 | 最多只存到1段，位子再多也用不到 |
| [一樣很慢，先存11秒，4個位子和5個位子](task4/index.html?net=1&total=10&slots=4&start=11&each=2&vs=5-11) | 等2秒、第23秒；不用等、第21秒 | 等2秒、第23秒；不用等、第21秒 | 影片只有10段，先存5段就夠播完，4個位子放不下 |

**自己按過的紀錄**，12/26晚上從上面挑六題，在自由實驗一步一步按，結果都跟預期的一樣

| 題目 | 按完的結果 | 我看到的 |
|---|---|---|
| CPU排程，(0,24)(0,3)(0,3)，先FCFS再換RR | 平均17，換成Quantum=4的RR變5.67 | 一眼就看出影片卡在前面。換成輪流做，平均等待時間從17秒降到5.67秒，不過全部做完一樣是第30秒 |
| CPU排程，(0,8)(1,4)(2,9)(3,5)，SJF | 順序P1、P2、P4、P3，平均7.75 | 下面直接有算式，很好懂 |
| 程序同步，沒有鎖，輪流按 | 計數器1，少算一次 | 真的只剩1，自己輪流按很快就懂為什麼會被蓋掉 |
| 程序同步，Mutex，中間故意按B | 計數器2 | B按下去變灰，寫「在等鎖」，A還鎖之後才換B |
| 頁面置換，1 2 1 3 4 1，3格 | FIFO 5次，LRU 4次 | 上下對照很清楚，還有箭頭標出第5格開始不同 |
| 頁面置換，1 2 1 3 4 2，3格 | FIFO 4次，LRU 5次 | 只改最後一個數字就反過來了 |

按的時候也發現，自由實驗一開始沒有開比較，第一次用的人要自己在左邊下面找「再跟另一種比」，後來就在圖的下面加了一個比較的按鈕，還沒開始就看得到。

除了自己按，還有三支自動測試：

- `node tests/run.js`：測每個主題的演算法。沒有鎖的20種順序、有Mutex的10種順序、死結的8種走法全部跑過；排程1200題、死結900題，頁面置換也出200組序列跑四種演算法，影片緩衝3500題，都跟另外用Python寫的一份比對，結果一樣。牌子的部分把16384種先後順序全部跑過，牌不會多也不會少。紀錄在[tests/algorithm-results.md](tests/algorithm-results.md)
- `python3 tests/ui_test.py`：開Chrome實際操作畫面，檢查按鈕、拖曳、倒帶、手機大小的版面、關掉3D的時候能不能用。第4站另外每1/30秒量一次桌上的東西，看名牌和說明有沒有寫錯。應該要跑哪些項目列在[tests/ui-plan.json](tests/ui-plan.json)，少跑哪一項會寫出來。紀錄在[tests/ui-results.txt](tests/ui-results.txt)
- `python3 tests/break_test.py`：故意把第4站弄壞，看上面那支測試抓不抓得到

測過的環境是Windows和Linux的Chrome。手機目前只用瀏覽器模擬過畫面大小和觸控，Safari和Firefox還沒有測。

## AI使用

主要使用Claude、ChatGPT，協助寫程式、製作3D場景、查資料、討論教學順序、檢查演算法，還有每一版做完之後的除錯和測試。每一版的成果由我操作過才驗收，要不要改、往哪個方向改也是我決定。

想做一個剛接觸作業系統的人也看得懂的模擬器，還有想到用3D模型、去找相關資料的是我；互動流程、視覺方向和用哪些素材，討論之後由我決定。實際操作時發現問題，再提出要怎麼改，例如：

- 一開始用2D向量圖畫的電腦很粗糙，後來整個改成3D場景
- 機殼一度做得太細長，風扇擋住零件、方向也不對，才換成水冷重做
- 第1站本來一次放太多專有名詞，改成先玩再講名稱
- 動畫和說明原本一起出現，我自己玩的時候眼睛顧不過來，看動畫就會漏掉字，後來改成看完動畫才解釋，也可以重播
- 鎖的鑰匙形狀、按鈕亮起來的時間也都改過

上面的測試紀錄可以自己點開核對。AI寫的演算法有另外用一份獨立的程式比對，不是只看畫面對不對。

## 參考來源與授權

- 主機板的3D模型改自[MotherBoard + Components](https://sketchfab.com/3d-models/motherboard-components-3bc94057328243d4b341a55f59160f8a)，作者Daniel Cardona，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 圖示用[Lucide](https://lucide.dev)（ISC、MIT），音效用[Kenney](https://kenney.nl/assets/interface-sounds)的Interface Sounds（CC0），字體由IBM Plex Sans TC改成（OFL），3D畫面用[three.js](https://threejs.org)（MIT）
- (0,24)(0,3)(0,3)、7 0 1 2…和1 2 3 4 1 2 5…這三題是作業系統的經典例題，見Silberschatz、Galvin、Gagne的Operating System Concepts
- [NITK OS Simulator v2](https://rvbilimagga.github.io/OS-simulator-v2/)只參考有哪些主題，畫面和程式都沒有使用

完整清單和改了什麼在[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

**© 2026 guogeng-lo. All Rights Reserved.**

本作品提供免費學習與教學展示使用。歡迎分享本站連結，或於非商業性教學、報告中引用適量畫面，並註明作品名稱、作者及來源。

除法令另有規定或另有授權外，未經事先書面同意，請勿將本作品的原創內容用於商業用途、重新發布、架設鏡像網站，或以其他名義發表。原始碼公開供閱讀與參考，並非開源授權。

完整使用條款請參閱[LICENSE.txt](LICENSE.txt)。

## 專案結構

```
index.html          首頁、3D教學、自由實驗
intro/              打開主機的教學
task1/ 到 task4/      每個主題的演算法、教學、自由實驗和獨立頁面
shared/             共用的樣式、播放控制、圖示、音效、字體
scene/              3D場景的程式和模型
tests/              自動測試和測試結果
about/              「幕後製作」的圖片
CHANGELOG.md        每一版改了什麼、為什麼改
build.js            做出放上網的版本
.github/workflows/  推上GitHub後自動測試、更新網站
```

直接打開`index.html`就能執行，不用安裝。下面這些只有要改程式或更新網站才需要，先執行一次`npm ci`：

| 指令 | 做什麼 |
|---|---|
| `npm test` | 測演算法 |
| `npm run scene` | 改了`scene/src`的3D程式之後重新打包 |
| `npm run build` | 做出放上網的版本，結果在`dist/`。程式會合成一個檔、壓縮、縮短變數名稱，不附Source Map |

推上`main`之後，GitHub Actions會先跑`npm test`（只有演算法，畫面測試是在自己電腦上跑的），再做出`dist/`放上GitHub Pages，所以網站上看到的程式是壓縮過的，完整的原始碼都在這個Repository裡。
