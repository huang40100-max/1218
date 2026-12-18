# 設計架構

## Design Movement

極簡日系 LifeWear 編輯感：以克制的留白、清楚的資訊階層與一抹 UNIQLO 紅，讓互動 3D ASCII 聖誕樹成為視覺主角。

## Core Principles

- **溫暖但不喧鬧**：賀詞採短段落卡片呈現，保有節慶情緒但不壓過 QR 樹。
- **日常即品牌**：UNIQLO wordmark 與 LifeWear 副標形成精準、易辨識的頁首識別。
- **功能隱於秩序**：連結輸入、樹款選擇、分享與下載維持原本清楚的操作層級。
- **可掃描優先**：不改動 QR 模組取樣、深色模組規則與直視 QR 匯出流程。

## Color Philosophy

以近黑背景承托 ASCII 樹的光點與雪景；UNIQLO 紅作為唯一主動作色，象徵品牌辨識與冬日溫度；奶油白與柔金色用於賀詞和節慶細節，讓視覺保持低調而有節日感。

## Layout Paradigm

畫布全螢幕沉浸式鋪底，品牌識別固定於左上，賀詞以左下浮動卡片承接情緒，控制面板維持右側獨立操作層。行動版改為上下堆疊，賀詞移至畫布上方的窄卡片，避免遮住底部控制列。

## Signature Elements

- 以紅色細線與小型圓角卡片作為 LifeWear 活動識別。
- 「UNIQLO / LifeWear」雙層字標，搭配小型像素星標。
- 賀詞卡片以半透明黑底與淡紅色光暈融入 ASCII 樹的舞台。

## Interaction Philosophy

每個互動都保持安靜、直接、可預期：輸入連結後 QR 重新組裝，點選樹款讓 QR 生長成樹，點樹切回可掃描視角。分享與下載沿用原有選單，不添加會打斷體驗的彈窗。

## Animation

保留 QR 組裝、樹木生長與相機傾斜的原有緩動。賀詞卡片只使用輕微淡入與邊框呼吸感；在 `prefers-reduced-motion` 下停用所有新增動態。

## Typography System

沿用 Geist Sans 與 Geist Mono：品牌 wordmark 使用等寬字體建立精準感，賀詞使用 Sans 以提升繁體中文閱讀性；標題採中等字重，正文採舒適行高。

## Brand Essence

讓品牌連結在冬日裡長成一棵可分享、可掃描的 3D ASCII 聖誕樹；個性：溫暖、克制、日常。

## Brand Voice

Headline：**讓溫暖成為這個冬天最貼身的日常。**
CTA：**探索 LifeWear**

## Wordmark & Logo

使用現有像素星標作為節慶符號，字標更新為 `UNIQLO` 主字與 `LifeWear` 副標；不新增外部圖片資產。

## Signature Brand Color

UNIQLO 紅：`#FF0000`，僅用於主要動作、細節光暈與活動標識，並以低透明度控制舞台上的視覺重量。
