import type { Manual } from './types';

export const manualEn: Manual = {
  title: "Owner's Manual",
  subtitle: 'From opening the shop to finding a setting, in the order you meet them',
  lead:
    'Everything here is free. There is no trial, no card, and no feature held back — ' +
    'if you can see it, you can use it.',

  sections: [
    {
      id: 'account',
      title: 'Creating your account',
      intro:
        'One account owns one shop. Sign up once, and everyone else who works for you is added ' +
        'later as an employee rather than signing up separately.',
      steps: [
        'Open the site and choose **Create your free account**.',
        'Enter your name, your mobile number and a password you will remember. The mobile number is how a customer recognises your shop on a receipt, so use the one your customers know.',
        'Check your email for the confirmation link and open it. Until you do, you can sign in but some pages will ask you to confirm.',
        'You are now signed in and the shop setup screen opens by itself.',
      ],
      notes: [
        'Forgot your password? Use **Forgot password** on the sign-in screen. No email is sent and none is needed: type your login, the mobile number the shop registered with, and the new password twice.',
        'After signing in, the app may ask whether you want to change your password. That means you are still using the one you were given. Change it, or tap **Not now** — nothing is held back either way, and you can change it any time from Settings.',
        'Never share your password with staff. Give them their own login instead — see *Employees* below. That way you can see who sold what, and you can remove one person without changing everybody else.',
      ],
    },

    {
      id: 'open-shop',
      title: 'Opening your shop',
      intro:
        'This runs once, the first time you sign in. It decides which screens you get, so take ' +
        'the two minutes.',
      steps: [
        'Enter the shop name as you want it printed on receipts, plus the address and phone.',
        'Choose the business type: **Grocery**, **Pharmacy** or **Restaurant**. A pharmacy gets batch numbers, expiry dates and strict FEFO; a restaurant gets a menu and recipes instead of plain products. A grocery gets neither and stays simpler.',
        'Pick your language. You can change it at any time from the globe button at the top of every screen.',
        'Finish. You land on the Dashboard.',
      ],
      notes: [
        'The business type can be changed later in **Settings → Business profile**, but changing it after you have stock is disruptive. Choose carefully now.',
        'If the country you open from uses Arabic, Urdu, Hindi, Nepali or Bangla, the app picks that language by itself on the first visit. Your own choice always wins over the guess.',
      ],
    },

    {
      id: 'dashboard',
      title: 'The Dashboard',
      intro: 'The first screen after you sign in: how today is going, and what needs you.',
      steps: [
        'The top row is **today** — what you sold, and what you made on it after cost.',
        'Next come the **Baki** tiles: how much the shop is owed in total, and how much of it is overdue.',
        'Below that is **stock**: how many items are low, short-dated or already expired. Each one opens the list it counts.',
        'The charts show the last 30 days of selling, your best lines, and how the Baki is ageing.',
        'The buttons at the top — **New sale**, **Collect Baki**, **Scan invoice** — are the three things most shops do most often.',
      ],
      notes: [
        'You only see what your role allows. A salesman sees what was sold, not what it cost or who owes what, so handing them a tablet does not hand them your margins.',
        'If a tile reads zero and you expected otherwise, check the date range — the top row is today alone, not the month.',
      ],
    },

    {
      id: 'first-sale',
      title: 'Your first sale',
      intro:
        'The POS is built to be faster than a calculator and a notebook. The target is a sale ' +
        'in a few seconds, without touching a mouse.',
      steps: [
        'Open **POS / Sell** in the sidebar.',
        'Type the first few letters of the product name. The best match is outlined and marked **Enter adds this**.',
        'Press **Enter**. The product is in the cart and the cursor is already in its quantity box.',
        'Type the quantity and press **Enter** again. You are back in the search box, ready for the next item.',
        'When the cart is right, choose **Guest (walk-in)** or **Registered customer**. A walk-in needs no details; a registered customer can owe you money.',
        'If the customer wants the receipt on their phone, type their **mobile number** in the box underneath. This is optional — leave it empty and the sale goes through exactly the same.',
        'If they come in often, tick **Regular customer** under the number. The tick only appears when the number is new to you.',
        'Pick how they paid — Cash, bKash, Nagad, Rocket, Card or Bank — then **Paid in full**, or type the amount they actually handed over.',
        'Press **F9** (or the **Complete sale** button). The receipt appears, with a **QR code** on it.',
        'Turn the screen to the customer and let them scan the QR with their own camera. The receipt opens on their phone and they walk away with it. You press nothing.',
      ],
      notes: [
        'Keyboard: **F2** jumps to the search box, **F4** to the amount, **F9** completes the sale. Enter never completes a sale by itself — a stray Enter must not be able to take money.',
        'A barcode scanner works with no setup. Scan, and the item is added straight away.',
        'The QR costs nothing and needs no connection to make — it is drawn on the device. The printed slip carries one too, so a customer who took paper can still put it on their phone later.',
        'Give a mobile number and WhatsApp opens by itself when the sale is done, with the receipt already written — you only tap send. It goes from **your own** WhatsApp, so the customer sees a message from your shop. The **Send on WhatsApp** button on the receipt does it again if you closed it by mistake.',
        'Only the number is asked for — no name, no address. It is kept on that sale alone and does not make a customer account. Picking a registered customer fills their number in for you; you can change it or clear it.',
        'Tick **Regular customer** and, once the receipt is out of the way, a small box asks for their name — just the name. Save it and the number is in your customer list for next time. Skip it and the sale stands with nothing kept.',
        'If the number is already one of your customers, the app says whose it is instead of offering the tick. There is nothing to save, and nothing you need to do.',
        'A long shopping list is not written out in the message. Instead it says how many items there were, with the total, and a link the customer taps to see the full receipt — which they can also print.',
        'Put your shop WhatsApp number in Settings once. The till then shows it whenever you type a number, so you can check the right account is signed in on the phone you are selling from, and the customer gets your number in the message to reply to.',
        'On a phone the screen shows one half at a time: **Products** and **Cart**. The bar at the bottom always shows the running total and the one thing to do next, so it is under your thumb.',
        'If the customer pays less than the total, the rest goes to their Baki automatically — but only for a registered customer, because an unnamed debt cannot be collected.',
        'Pharmacy: the earliest-expiring batch is picked for you (FEFO). Expired stock cannot be sold at all.',
      ],
    },

    {
      id: 'stock-in',
      title: 'Putting stock in',
      intro:
        'Two ways in: photograph the supplier invoice and let the app read it, or type it. ' +
        'Scanning is free and runs on your own phone or computer — nothing is uploaded.',
      steps: [
        'Open **Stock In → Scan Invoice**.',
        'Take a photo of the supplier invoice, or choose a PDF. Hold the paper flat, fill the frame, and keep the light even — a crooked, shadowed photo is the main reason a scan comes out wrong.',
        'Wait while it reads. A long invoice takes longer; every page of a PDF is read, not only the first.',
        'Check the table it produces. Anything it could not read is tinted amber. Correct those cells, and correct anything else that looks wrong.',
        'If a warning says rows are missing, scroll the original and add them by hand before saving. The app compares what it read against the invoice total and tells you when the two do not agree.',
        'Choose the vendor, then save. Stock, batches and expiry dates all update together.',
      ],
      notes: [
        'Scanning reads **printed English** invoices. Handwriting is not supported — type those.',
        'No internet is needed to scan. It runs in your browser.',
        'To put stock in without an invoice, use **Products → Add product**, or open a product and add a batch.',
        'Every scan is kept. See *Scan History* below.',
      ],
    },

    {
      id: 'scan-history',
      title: 'Looking at an old scan',
      intro: 'Every invoice you have scanned stays, so you can check what a supplier charged.',
      steps: [
        'Open **Stock In → Scan History**.',
        'Each row shows when it was scanned, which vendor, how many items were found and whether it was saved.',
        'Open one to see the invoice as it was read, line by line.',
      ],
    },

    {
      id: 'baki',
      title: 'The Baki Khata',
      intro:
        'Your credit ledger, replacing the paper one. Every unpaid sale lands here by itself — ' +
        'you never write a Baki entry by hand.',
      steps: [
        'Open **Baki Khata** in the sidebar.',
        'The top shows the total owed to you, how many customers owe it, what you collected today, and how much is more than 90 days old.',
        'Each customer is a row — on a phone, a card — with the amount owed broken into 0–30, 31–60, 61–90 and 90+ days. Old debt is the debt that does not come back, which is why it has its own column.',
        'Open a customer to see every sale and every payment, and the running balance after each.',
        'When they pay, press **Joma** and enter the amount. The balance updates and a receipt can be printed.',
      ],
      notes: [
        'Set a credit limit per customer in **Customers**. The POS warns you before a sale pushes someone past it.',
        'You can turn credit off for one customer without touching anyone else.',
        'The reminder button sends a message about the balance, if you have set a channel up in Settings. Without one configured, it tells you plainly rather than pretending to send.',
      ],
    },

    {
      id: 'customers',
      title: 'Customers',
      intro: 'Needed for anyone who buys on credit. Walk-in buyers need no record at all.',
      steps: [
        'Open **Customers → Add customer**.',
        'Name and mobile number are enough. A credit limit is worth setting for anyone who takes Baki.',
        'Use the pencil on a row to change any of it later.',
      ],
    },

    {
      id: 'vendors',
      title: 'Vendors and orders',
      intro: 'Who you buy from, and what you have asked them for.',
      steps: [
        'Open **Stock In → Vendors** to add a supplier: company name, contact, phone.',
        'Scanned invoices are filed against the vendor you pick, so you can see one supplier\'s history.',
        '**MR/SR Orders** holds what you have ordered and what has actually arrived, so a part-delivered order is visible rather than forgotten.',
      ],
    },

    {
      id: 'employees',
      title: 'Employees and what they can see',
      intro:
        'Everyone who works for you, whether or not they sign in. Both the HR record and the ' +
        'permissions live here.',
      steps: [
        'Open **Employees → Add employee**.',
        'Fill in the HR side: name, designation, employment type, joining date, salary and cycle, phone and address. Save.',
        'Open the person again and go to **Access**. Choose a role — **Manager**, **Cashier** or **Staff**. The line underneath says in one sentence what that role can and cannot do.',
        'Tap **Give a login**. Their mobile number is already filled in and the password starts at **123456789**. That number *is* the login — no email address is needed.',
        'The password is then shown once. Tap **Send on WhatsApp** and it goes to their own phone with the shop\'s name. They are asked to change it the first time they sign in.',
        'If one person needs something unusual, open **What they can do** and tick the individual permissions. The role is the starting point, not a cage.',
      ],
      notes: [
        'Someone with no login is still recorded, paid and reported on. Give a login only to the people who actually use the app.',
        'A cashier sees selling and nothing else by default — not your profit, not your purchase prices. A salesman sees even less.',
        'Once each person has their own login, **Reports → Sales** shows who sold what: invoices and takings per person for the last thirty days.',
        'If someone forgets their password, open their Access tab and tap **Set password**. They can also do it themselves from **Forgot your password?** using their mobile number.',
        'When someone leaves, tap **Remove login**. They can no longer sign in, but their name stays on every sale they made — the record is not rewritten because a person left.',
        'You cannot remove your own ability to manage employees. The app refuses, so you cannot lock yourself out of your own shop.',
      ],
    },

    {
      id: 'expenses',
      title: 'Expenses',
      intro:
        'What the shop spends outside buying stock: electricity, water, internet, rent, staff ' +
        'tea, biscuits, transport, repairs. Without these, your profit figure is a fiction.',
      steps: [
        'Open **Expenses → Add expense**.',
        'Pick a category, enter the amount, the date and who it was paid to.',
        'Save. It appears immediately in Profit & Loss.',
      ],
      notes: [
        'Profit & Loss subtracts expenses only when you can see expenses. If your account cannot, the figure is labelled **Gross profit** instead, so nothing lies to you about what it includes.',
      ],
    },

    {
      id: 'inventory',
      title: 'Stock, shelves and warnings',
      intro: 'What you have, where it is, and what is about to become a problem.',
      steps: [
        '**Inventory → Products**: everything you sell, with stock on hand, selling price, stock value and shelf. The pencil edits any of it.',
        '**To add a product**, press **Add product**. Only two things are required — the name and the **SKU**, your own short code for it (GR-RICE-MINI). ' +
          'Everything else can wait. **Unit** matters most after that: kg, gram, piece, packet, bottle, litre. Sell loose rice by the kg and bottles by the bottle; ' +
          'the till then counts in the same words you use at the counter.',
        '**To file it under a category**, pick one from the **Category** box in that same dialog. The list came with your trade — a grocery gets Rice & Lentils, ' +
          'Oil & Spices, Snacks & Drinks, Dairy & Eggs and Household; a pharmacy gets Tablet, Syrup, Injection and Cream / Ointment. ' +
          'A product with no category still sells perfectly well, so leave it blank rather than forcing a wrong one.',
        'Categories are **for finding things, not for pricing**. Use the box above the product list to show one category at a time when the list gets long. ' +
          'Nothing about money or stock depends on which one you choose.',
        '**You cannot add a category of your own yet.** If something you sell fits none of them, leave the category blank and rely on the name and SKU — ' +
          'search reads both, so a good SKU is worth more than a category.',
        '**Inventory → Batches**: for a pharmacy, each batch with its number, expiry and quantity.',
        '**Inventory → Locations**: your godown, shop floor, shelves and cold box. Once set, the POS tells a new helper where to find the item.',
        '**Inventory → Alerts**: low stock, short-dated and expired, all in one place. The sidebar shows the count.',
        '**Inventory → To-Buy List**: what to order, with suggested quantity and the cost, plus what has been sitting unsold and tying up your money.',
      ],
    },

    {
      id: 'restaurant',
      title: 'Restaurant: menu, recipes and orders',
      intro: 'Only for a shop set up as a Restaurant. Your menu sells dishes; your store holds ingredients.',
      steps: [
        '**Restaurant → Recipes**: tell the app what a dish is made of — so much rice, so much oil, so much chicken. This is what links the menu to your store.',
        '**Restaurant → Menu**: the dishes you sell and their prices. A dish whose ingredients have run out switches itself off, so nobody takes an order you cannot cook.',
        '**Restaurant → Orders**: live table orders (KOT). Take the order, send it to the kitchen, and settle it when they pay.',
        'Selling a dish takes its ingredients out of stock automatically, using the recipe. You never count rice by hand.',
      ],
      notes: [
        'Set the recipe before you put a dish on the menu. Without one the dish still sells, but nothing comes out of your store and your stock figures drift.',
        'A grocery or pharmacy never sees these screens.',
      ],
    },

    {
      id: 'reports',
      title: 'Reports',
      intro: 'What the shop actually did. Choose 7, 30 or 90 days at the top.',
      steps: [
        'Open **Reports**.',
        '**Sales & revenue**: the daily trend, your best sellers and how people paid.',
        '**Profit & Loss**: revenue, cost of goods, expenses and what is left.',
        '**Baki collection**: what you gave on credit against what came back.',
        '**Print** produces a clean copy for your records or your accountant.',
      ],
    },

    {
      id: 'settings',
      title: 'Settings',
      intro: 'Four tabs. Everything about how your shop works is in one of them.',
      steps: [
        '**Business profile** — shop name, address, phone, business type, currency and what prints at the bottom of a receipt.',
        '**Inventory rules** — strict FEFO, blocking expired stock, showing shelf locations on the POS, low-stock level, and receipt width (58mm, 80mm or A4).',
        '**Shop setup** — whether Baki is on, default credit limit, and the other day-to-day switches.',
        '**Team** — who can sign in, and what each of them may do.',
      ],
    },

    {
      id: 'language',
      title: 'Language',
      intro:
        'English, বাংলা, हिन्दी, اردو, العربية and नेपाली. Arabic and Urdu lay the whole screen ' +
        'out right to left.',
      steps: [
        'Press the globe button at the top of any screen.',
        'Choose a language. The page changes at once and stays that way next time.',
      ],
      notes: [
        'This manual is written in English and Bangla. The rest of the app is in all six.',
      ],
    },
  ],

  where: [
    { task: 'Sell something', go: 'POS / Sell' },
    { task: 'See who owes me money', go: 'Baki Khata' },
    { task: 'Take a Baki payment', go: 'Baki Khata → open the customer → Joma' },
    { task: 'Set a customer credit limit', go: 'Customers → pencil on the row' },
    { task: 'Scan a supplier invoice', go: 'Stock In → Scan Invoice' },
    { task: 'Look at an invoice I scanned before', go: 'Stock In → Scan History' },
    { task: 'Add a supplier', go: 'Stock In → Vendors' },
    { task: 'Check what I ordered and what arrived', go: 'Stock In → MR/SR Orders' },
    { task: 'Add or edit a product', go: 'Inventory → Products' },
    { task: 'Add a batch or expiry date', go: 'Inventory → Batches' },
    { task: 'Set up shelves and the godown', go: 'Inventory → Locations' },
    { task: 'See what is running out or expiring', go: 'Inventory → Alerts' },
    { task: 'Decide what to buy next', go: 'Inventory → To-Buy List' },
    { task: 'Record electricity, rent, tea or snacks', go: 'Expenses → Add expense' },
    { task: 'Add a staff member', go: 'Employees → Add employee' },
    { task: 'Change what a staff member can see', go: 'Employees → pencil → Permissions' },
    { task: 'See my profit', go: 'Reports → Profit & Loss' },
    { task: 'See my best sellers', go: 'Reports → Sales & revenue' },
    { task: 'Change the shop name on receipts', go: 'Settings → Business profile' },
    { task: 'Change receipt paper size', go: 'Settings → Inventory rules' },
    { task: 'Turn FEFO or expiry blocking on or off', go: 'Settings → Inventory rules' },
    { task: 'Turn Baki on or off', go: 'Settings → Shop setup' },
    { task: 'Invite someone to sign in', go: 'Settings → Team' },
    { task: 'Change the language', go: 'Globe button, top of any screen' },
    { task: 'Change my own password', go: 'My Profile, top right' },
  ],
};
