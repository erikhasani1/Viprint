# Viprint — Lider në Inovacion

Një faqe interneti moderne (single-page) për **Viprint**, shtypshkronja lider në Kosovë — e rindërtuar bazuar në përmbajtjen e [vi-print.com](https://vi-print.com/).

## Përmbajtja e faqes

- **Hero / slider** — 3 slide me mesazhet kryesore
- **Statistika** — viti i themelimit, vite përvojë, klientë, makina
- **Për Ne** — historia e kompanisë (që nga viti 1981) + citati i CEO-s
- **Pse Viprint?** — ekzekutim i besueshëm, shërbime të shpejta, cilësi
- **Shërbimet** — shtyp offset, digjital, efekte speciale, plastifikim & shtancim
- **Efekte speciale** — embosim/debosim, folie e nxehtë, llak parcial, shtyp fluorescent
- **Produktet** — fletëpalosje, vizitkarta, libra, kuti, folie ari, wobbler
- **Makineritë** — 12 makina moderne (Man Roland, Heidelberg, MBO…)
- **Klientët** — dëshmi nga VM3, Meridian Express, Puzzle Media
- **Lajme** — 3 artikuj nga blogu
- **Kontakti** — formular + të dhëna kontakti + rrjetet sociale

## 🎮 Press Rush — mini-loja

Në krye-djathtas të hero-it ndodhet butoni **"Luaj Press Rush"**, që hap një mini-lojë arcade me temë shtypshkronje:

- Lëviz **kokën e shtypit** me miun, gishtin, ose shigjetat `←` `→`
- Ke **60 sekonda** — mblidh sa më shumë pikë para se të mbarojë koha
- Kap **fletët e shtypura** (+10) dhe **folien e artë** (+50)
- Shmang **pikat e bojës** — çdo goditje humb një jetë (3 jetë gjithsej)
- **Pauzë** me butonin `⏸` ose tastin `P` — koha dhe pikët ngrijnë
- **Kombo** shumëfishon pikët (deri x5); nivelet rriten çdo 150 pikë
- Rekordi ruhet lokalisht (`localStorage`), zëri fiket me butonin 🔊
- `Esc` mbyll lojën, `F` ekran i plotë

Loja është plotësisht në `<canvas>`, pa dependenca, dhe funksionon në desktop e mobil.

## Struktura

```
Viprint/
├── index.html
├── css/
│   └── styles.css
├── js/
│   ├── main.js
│   └── game.js
└── assets/
    └── img/
        ├── logo.png
        ├── slide-1.jpg … slide-3.jpg
        └── product-*.jpg
```

## Si ta hapni

Thjesht hapni `index.html` në një shfletues, ose shërbeni dosjen me një server statik:

```bash
python -m http.server 8000
# pastaj vizitoni http://localhost:8000
```

## Teknologji

HTML5 + CSS3 (CSS Grid / Flexbox) + JavaScript vanilla. Pa dependenca, pa build — plotësisht statike dhe responsive.
