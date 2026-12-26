# 立体迷路

階段や橋を上り下りして、星のゴールを目指す3D迷路ゲームです（全10面）。

遊ぶ: https://shigekoko1201-oss.github.io/rittai-meiro/

- パソコン: 矢印キーで進む、Q / E で視点を回す、Z で1手戻す、R で最初から
- スマホ・タブレット: スワイプで進む、画面下のボタンで視点を回す・戻す

## 直すとき
`index.html` は自動で作られるファイルです。`src/` を直してから作り直します。

1. `npm install`
2. 面を直す・足すときは `src/levels.js`（記号の説明はファイルの先頭）
3. `npm test`（全部の面がクリアできるか確かめる）
4. `npm run build`（`index.html` ができる）

3D表示に [Three.js](https://threejs.org/)（MITライセンス）を使っています。
