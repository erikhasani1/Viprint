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

Në krye-djathtas të hero-it ndodhet butoni **"Luaj Press Rush"**, që hap një mini-lojë arcade me 3 faza, me temë shtypshkronje:

**Faza 1 — Shtypja.** Lëviz **kokën e shtypit** me miun, gishtin ose shigjetat `←` `→`; ke **60 sekonda** për të mbledhur pikë. Kap **fletët e shtypura** (+15) dhe **folien e artë** (+75), shmang **pikat e bojës** (çdo goditje humb një jetë). **Sapo kalon 1500 pikë, Faza 2 fillon direkt.**

**Faza 2 — Dizajni.** Dizajno **5 kartëvizita** sipas kërkesave të klientëve — përputh ngjyrën, efektin dhe vendosjen e logos përpara se të mbarojë koha. Gabimet penalizojnë kohën, koha e mbaruar humb një jetë.

**Faza 3 — Dorëzimi & Shitja.** Hip në furgon dhe **nguaj në rrugë** drejt 3 klientëve — rruga rrjedh poshtë teksa afrohesh (shiko distancën në metra). **Shmang trafikun dhe bojën**, kap **pakot** (+15) dhe **pakot e arta** (+75) për pikë e kohë shtesë; çdo përplasje humb një jetë (me mbrojtje të shkurtër pas goditjes). Më pas shiti me **çmim të ulët** (+50), **të drejtë** (+150) ose **të lartë** (+300, por klienti mund ta refuzojë).

- **Kombo** shumëfishon pikët (deri x5); nivelet rriten çdo 200 pikë
- **Pauzë** me butonin `⏸` ose tastin `P` — koha dhe pikët ngrijnë
- Rekordi ruhet lokalisht (`localStorage`), zëri fiket me butonin 🔊
- `Esc` mbyll lojën, `F` ekran i plotë

Loja është plotësisht në `<canvas>` + DOM (desk dizajni, dialogu i shitjes), pa dependenca, dhe funksionon në desktop e mobil. Logjika e 3 fazave verifikohet me një harness testimi me DOM-stub në Node (të dhënat e fazave, porta 1500, shitjet dhe fitoren).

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
