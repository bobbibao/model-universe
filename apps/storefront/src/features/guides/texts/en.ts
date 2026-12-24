import type { IGuide } from '../guide';

export const EN_GUIDES: readonly IGuide[] = [
  {
    slug: 'gunpla-la-gi-phan-biet-hg-rg-mg-pg',
    title: 'What is Gunpla? HG, RG, MG, PG, SD and EG explained',
    description:
      'Gunpla are Gundam plastic model kits by Bandai. How HG, RG, MG, PG, SD and EG differ in scale, detail and difficulty, so you can choose the right one.',
    answer:
      'Gunpla (Gundam plastic model) are plastic model kits by Bandai: you cut the parts from their frames and snap them together, without glue. The main grades differ in scale and detail: HG 1/144 is easy to build, RG 1/144 is highly detailed, MG 1/100 has an inner frame, PG 1/60 is the largest and most complex, SD has big-headed proportions, and EG is made for beginners.',
    published: '2026-11-14',
    updated: '2026-12-25',
    sections: [
      {
        heading: 'The grades and their scales',
        paragraphs: [
          'The scale tells how many times smaller the model is than the "real" machine in the series: 1/144 is about 12–14 cm tall, 1/100 about 18–20 cm, and 1/60 about 30 cm.',
        ],
        list: [
          'EG (Entry Grade), 1/144: few parts, built by hand without tools. A good first model.',
          'HG (High Grade), 1/144: the most popular grade with the most models, built in one sitting.',
          'RG (Real Grade), 1/144: the size of an HG, with detail and colours close to an MG; the parts are small and ask for patience.',
          'MG (Master Grade), 1/100: an inner frame, flexible joints and much mechanical detail.',
          'PG (Perfect Grade), 1/60: the largest, most complex and most detailed; usually for experienced builders.',
          'SD (Super Deformed): a big head on a small body, no fixed scale, quick to build.',
        ],
      },
      {
        heading: 'Which grade fits you',
        paragraphs: [
          'Choose HG to build quickly and collect many models. Choose MG for one beautiful display model with mechanical depth. RG suits those who love detail but have little space. PG is a project for many days.',
          'Bandai is not alone: many other brands make mecha kits of their own design, such as the Chinese kits by Motor Nuclear, CangDao or Moshow.',
        ],
      },
    ],
    questions: [
      {
        question: 'Do I need glue and paint for Gunpla?',
        answer:
          'No. Gunpla are designed to snap together without glue, and the plastic is already coloured. Painting, panel lining and a top coat only make the model look better, if you like.',
      },
      {
        question: 'HG and RG are both 1/144. What is the difference?',
        answer:
          'They are the same size, but an RG has more parts, finer colour separation and more complex joints. An HG has fewer parts, so it is easier and quicker to build.',
      },
    ],
    related: [
      { label: 'All models for sale', path: '/cua-hang' },
      { label: 'Which model should a beginner buy?', path: '/huong-dan/nguoi-moi-nen-mua-mo-hinh-nao' },
    ],
  },
  {
    slug: 'nguoi-moi-nen-mua-mo-hinh-nao',
    title: 'Which model should a beginner buy? Choosing your first kit',
    description:
      'How to choose your first model kit: start with few parts, stay within your budget, pick a design you love, and know what to look at when buying pre-owned.',
    answer:
      'A beginner should start with a model that has few parts, needs no glue and does not cost too much, such as an EG or HG in 1/144. Pick a design you really like, so that you want to finish it, and move on to more detailed grades such as RG or MG later.',
    published: '2026-11-14',
    updated: '2026-12-25',
    sections: [
      {
        heading: 'Three things to weigh',
        paragraphs: [],
        list: [
          'Difficulty: the more small parts, the easier it is to give up. A model with few parts teaches you to cut, clean and assemble.',
          'Budget: count the basic tools too (nippers, a hobby knife). A modest model you finish is better than an expensive one you abandon.',
          'Taste: pick a design you like from a series, a game, or simply because it looks good.',
        ],
      },
      {
        heading: 'New or pre-owned',
        paragraphs: [
          'A new model still has its parts on their frames, for those who want to build it from the start. A pre-owned one usually costs less and may be out of production; it can be unbuilt or already built.',
          'At Model Universe every pre-owned model states its condition: built or not, whether accessories are missing and which defects it has. Read the condition of the very model you choose before you order.',
        ],
      },
      {
        heading: 'If you want advice',
        paragraphs: [
          'The AI assistant on this site can filter models by budget, brand, scale and condition, and compare those for sale. You can also message the shop on Zalo or call the hotline.',
        ],
      },
    ],
    questions: [
      {
        question: 'How long does an HG take to build?',
        answer:
          'It depends on the model and on your skill. A beginner usually finishes an HG in about 2 to 5 hours when only cutting and assembling, without paint or panel lines.',
      },
      {
        question: 'Can children build model kits?',
        answer:
          'Yes, those with few parts, but the tools are sharp and small parts can be swallowed, so an adult should help. The maker prints a recommended age on the box.',
      },
    ],
    related: [
      { label: 'Basic tools for building', path: '/huong-dan/dung-cu-lap-rap-mo-hinh-co-ban' },
      { label: 'What is Gunpla? The grades explained', path: '/huong-dan/gunpla-la-gi-phan-biet-hg-rg-mg-pg' },
      { label: 'Ask the shop for advice', path: '/contact' },
    ],
  },
  {
    slug: 'dung-cu-lap-rap-mo-hinh-co-ban',
    title: 'Basic model-building tools for beginners',
    description:
      'The tools you need to build a model kit: nippers, a hobby knife, sandpaper and tweezers; and the extra steps such as panel lines, decals and a top coat.',
    answer:
      'A plastic model needs only three tools: plastic nippers to cut the parts from their frames, a hobby knife to clean the cut marks, and sandpaper or a file to smooth them. Tweezers, a panel-line pen and a top coat are extras for when you want the model to look better.',
    published: '2026-11-14',
    updated: '2026-12-25',
    sections: [
      {
        heading: 'The least you need',
        paragraphs: [],
        list: [
          'Plastic nippers: cut the parts from the frame. Cut a little away from the part first and then close to it, so that the plastic does not turn white.',
          'A hobby knife: trims the plastic left at the cut mark.',
          'Sandpaper or a file: smooths the cut marks, from coarse to fine.',
        ],
      },
      {
        heading: 'Good to have',
        paragraphs: [],
        list: [
          'Tweezers: place decals and small parts.',
          'A panel-line pen: brings out the grooves of the armour.',
          'A matte or gloss top coat: protects the surface, holds the decals and changes the shine of the plastic.',
          'A cutting mat and a box with compartments: keep the table tidy and no part gets lost.',
        ],
      },
      {
        heading: 'The basic order of work',
        paragraphs: [
          'Follow the manual in the box: cut the parts by number, clean the cut marks, build each section (head, body, arms, legs, weapons) and join them. Add panel lines and decals before the top coat.',
        ],
      },
    ],
    questions: [
      {
        question: 'Can I use scissors or nail clippers instead of nippers?',
        answer:
          'They cut, but they easily whiten or crack the plastic and leave ugly marks. Basic plastic nippers are the first tool worth buying.',
      },
      {
        question: 'Do I have to paint the model?',
        answer:
          'No. The plastic is already coloured. Many people only add panel lines and a matte top coat, and the model looks quite different.',
      },
    ],
    related: [
      { label: 'Which model should a beginner buy?', path: '/huong-dan/nguoi-moi-nen-mua-mo-hinh-nao' },
      { label: 'Ask the shop for help with building', path: '/contact' },
    ],
  },
  {
    slug: 'kinh-nghiem-mua-mo-hinh-2hand',
    title: 'Buying a pre-owned model: what to check',
    description:
      'Five things to check when you buy a pre-owned model kit: accessories, joints and plastic, box and manual, how it was finished, and what the seller states.',
    answer:
      'Check five things on a pre-owned model: whether the accessories and weapons are complete, whether joints are loose or pegs broken, whether the plastic was glued or has yellowed, whether the box and the manual are there, and how far it was built, painted or modified. A trustworthy seller states each of them.',
    published: '2026-11-14',
    updated: '2026-12-25',
    sections: [
      {
        heading: 'The five checks',
        paragraphs: [],
        list: [
          'Accessories and weapons: compare them with the list in the manual or the picture on the box.',
          'Joints and pegs: a loose joint makes posing hard; a broken peg usually needs glue.',
          'The surface: glue marks, rough cut marks, scratches, yellowing from sunlight.',
          'Box and manual: they matter to collectors and when you sell the model again.',
          'The finish: unbuilt, built, panel-lined, painted or modified (custom).',
        ],
      },
      {
        heading: 'How Model Universe describes pre-owned models',
        paragraphs: [
          'Every pre-owned model on this site is listed on its own, with its own condition, price and stock: new, pre-owned, missing accessories or with defects, and whether it is built. One model can be offered in several conditions; choose the one whose condition you accept.',
          'Pictures of the maker only show what the model looks like; they do not prove the condition of one pre-owned item. If you need real photos, message the shop before you order.',
        ],
      },
    ],
    questions: [
      {
        question: 'Should I buy a pre-owned model with missing accessories?',
        answer:
          'Yes, if you do not need them and the price reflects what is missing. Read the list of missing accessories in the description carefully.',
      },
      {
        question: 'How do I sell a model I own?',
        answer:
          'Model Universe buys and trades models, also when they are built, incomplete or boxless; the price follows the real condition. Send a request with photos on the Buyback page.',
      },
    ],
    related: [
      { label: 'Models for sale at the shop', path: '/cua-hang' },
      { label: 'Buyback', path: '/services/sell' },
      { label: 'Trade', path: '/services/trade' },
    ],
  },
  {
    slug: 'kit-trung-quoc-motor-nuclear-cangdao-moshow',
    title: 'Chinese kits: how Motor Nuclear, CangDao and Moshow differ from Gunpla',
    description:
      'Chinese kits are original mecha model kits by brands such as Motor Nuclear, CangDao and Moshow. How they differ from Gunpla, and what to look at before buying.',
    answer:
      'Chinese kits here means mecha model kits that Chinese brands design themselves, such as Motor Nuclear, CangDao and Moshow; they are not copies of Gunpla. Many are inspired by figures of history and myth, carry many layers of armour, and some use a metal frame. Specifications differ from model to model, so read the description.',
    published: '2026-11-14',
    updated: '2026-12-25',
    sections: [
      {
        heading: 'How they differ from Gunpla',
        paragraphs: [],
        list: [
          'Design: characters and machines of each brand, many from the Three Kingdoms, Journey to the West or the four mythical beasts.',
          'Material: depending on the model, all plastic, or with a frame and parts of metal.',
          'Difficulty: many have a large number of parts and layers of armour, for people who have built a few models already.',
          'Model codes: every brand has its own (such as MNP and MNQ of Motor Nuclear), handy to find the right model and colour version.',
        ],
      },
      {
        heading: 'Before you buy',
        paragraphs: [
          'One model often comes in several colours or special versions at different prices. Compare the model code, the version, the scale and the condition (new or pre-owned, built or not) on its page.',
        ],
      },
    ],
    questions: [
      {
        question: 'Are Chinese kits copies?',
        answer:
          'The brands named here (Motor Nuclear, CangDao, Moshow) make models of their own design, not copies of Gunpla.',
      },
      {
        question: 'Where do I find a model by a code such as MNP-XH03?',
        answer:
          'Type the model code into the search of the store or ask the AI assistant on this site; every model page states the code, the brand, the scale and the condition.',
      },
    ],
    related: [
      { label: 'Motor Nuclear models', path: '/cua-hang/mo-hinh-motor-nuclear' },
      { label: 'CangDao models', path: '/cua-hang/mo-hinh-cangdao' },
      { label: 'Moshow models', path: '/cua-hang/mo-hinh-moshow' },
    ],
  },
  {
    slug: 'cach-bao-quan-mo-hinh',
    title: 'How to look after models: humidity, dust and yellowing',
    description:
      'Keep your models in good shape: no direct sunlight, dry air, little dust, gentle cleaning and careful posing, so that joints stay firm and plastic stays white.',
    answer:
      'Keep models dry and away from direct sunlight and dust: use a glass cabinet or a display case, add silica gel where it is humid, and dust them now and then with a soft brush. Sun and heat make plastic yellow and brittle; humidity loosens decals and rusts metal parts.',
    published: '2026-11-14',
    updated: '2026-12-25',
    sections: [
      {
        heading: 'The three enemies of a model',
        paragraphs: [],
        list: [
          'Sun and heat: UV light turns white plastic yellow and fades colours; do not place models by a sunny window.',
          'Humidity: loosens decals, brings mould to boxes and rust to metal parts; use silica gel or a dry cabinet.',
          'Dust: settles between the armour and is hard to remove; a closed glass cabinet saves much cleaning.',
        ],
      },
      {
        heading: 'Cleaning and posing',
        paragraphs: [
          'Dust with a soft brush or an air blower. Do not use strong solvents: they can damage plastic, paint and decals.',
          'A strained pose held for long loosens the joints. Give heavy models a stand to take the load off their legs.',
        ],
      },
      {
        heading: 'Keep the box and the manual',
        paragraphs: [
          'Keep the box, the manual and the spare parts. A model with its box and all accessories is valued higher when you sell, trade or pawn it.',
        ],
      },
    ],
    questions: [
      {
        question: 'Can yellowed plastic be restored?',
        answer:
          'Hardly ever completely. Prevention works best: no direct sunlight, and a top coat with UV protection if you use one.',
      },
      {
        question: 'Should I take a model apart and box it when it is not on display?',
        answer:
          'You can. Take it apart into large sections, wrap each one and put silica gel in the box; do not open tight joints often, because the pegs wear out.',
      },
    ],
    related: [
      { label: 'Buyback', path: '/services/sell' },
      { label: 'Pawn', path: '/services/pawn' },
      { label: 'Buying a pre-owned model: what to check', path: '/huong-dan/kinh-nghiem-mua-mo-hinh-2hand' },
    ],
  },
] as const;
