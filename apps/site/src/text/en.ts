import { PINGO_IS_OPEN } from "../settings.ts";
import type { Story } from "./story.ts";
import { decisions } from "./story.ts";

/** Written again for English, and free to say it another way. */
export const en: Story = {
  dropped: {
    items: [
      {
        name: "codes, activation and a PIN",
        stayed: PINGO_IS_OPEN
          ? "the account you already have, and nothing to memorize."
          : "the account you already have, and nothing else. Coming before launch.",
        why: PINGO_IS_OPEN
          ? "This one was real. To get in, you activated the browser, saved a recovery code and, at work, typed a PIN from an email. Three locks on a notepad. It only took using it to see how silly that was."
          : "This one is still there, on its way out. To get in, you activate the browser, save a recovery code and, at work, type a PIN from an email. Three locks on a notepad. It only took using it to see how silly that is.",
      },
      {
        name: "shared clipboard",
        stayed: "an inbox that keeps things until you show up.",
        why: "Copy here, paste there, instantly. Except one was in your pocket and the other was asleep.",
      },
      {
        name: "tiny text box",
        stayed: "the whole page.",
        why: "A little box above your recent notes. Some ideas run for five minutes and don't fit in it.",
      },
      {
        name: "save button",
        stayed: "it saves while you write.",
        why: "Nobody remembers to hit save while crossing a street.",
      },
      {
        name: "second editor",
        stayed: "a + that keeps this note and opens another.",
        why: "One for jotting, one for proper writing. You'd have to choose before knowing how big the idea was.",
      },
      {
        name: "notebook",
        stayed: "one cheerful drop.",
        why: "A cover and a spiral on the screen. Lovely, and just like all the others.",
      },
      {
        name: "review queue",
        stayed: "nothing. An idea can sit as long as it likes.",
        why: "A list of ideas waiting for your verdict, every week. You have bills for that.",
      },
    ],
    say: PINGO_IS_OPEN
      ? "Pingo nearly had all seven. The first one lasted until people tried it."
      : "Pingo nearly had all seven. The first one is packing its bags.",
    stayed: "Instead",
    word: { lines: ["dıt", "ched"], says: "ditched" },
  },
  flight: {
    carry: "Take it to the computer",
    delivered: "Delivered!",
    field: "Your idea",
    identical: {
      say: "It lands just as it left. Odd capitals and all.",
      sheets: [
        `refactor the shipping quote

- do NOT touch checkout
- empty zip returns 422:
    { "error": "zip is required" }
- run the tests  BEFORE calling me`,
        `aunt Lu's cake

3 eggs
1 cup (the BLUE one) of sugar
old oven, 10 more minutes`,
        "heyy, there at 7!! bring ice",
      ],
      text: "A long prompt for your coding agent. Your aunt's recipe. The message you rewrite three times before sending. Pingo won't bold it, curl your quotes or tidy up a stray space. Copy, paste, and out comes the text that went in.",
    },
    privacy: "What you write here never leaves this page.",
    say: "You write it. Pingo takes it there.",
    try: "Write your own and press\u00a0+",
    there: { lines: ["thıs"], says: "this" },
    word: { lines: ["thıs"], says: "this" },
  },
  folder: "en",
  footer: {
    code: "Open source",
    privacy: "Privacy",
    terms: "Terms",
  },
  go: {
    closed: {
      button: "See the code",
      text: "Pingo opens to everyone soon. Until then, you can see how it's made.",
    },
    open: {
      button: "Open Pingo",
      text: "Sign in with Google and start writing.",
    },
    say: "The next idea is already on its way.",
    soon: "Opening soon",
    word: { lines: ["wrıte"], says: "write" },
  },
  idea: {
    caught: "Got it!",
    fading: {
      say: "While you look for somewhere to put it, it leaves.",
      steps: [
        {
          text: "what if the party was in the yard, with grandma's table and string lights?",
          when: "now",
        },
        {
          text: "what if the party was in the yard, with grandma's table and",
          when: "one step",
        },
        { text: "a party. was there a table?", when: "two steps" },
        {
          text: "it was really good, that much is certain",
          when: "three steps",
        },
      ],
      text: [
        "Find the app, pick a folder, think of a title. By the time the cursor blinks, all you remember is that it was a good one.",
        "Pingo opens ready for you to write. Type or dictate, one line or five minutes of it. It saves as you go, so there's nothing left to remember. Put the phone back in your pocket.",
      ],
    },
    say: ["The idea shows up mid-walk.", "Three steps later, it's gone."],
    text: "Pingo catches it. You write on your phone and keep walking. Later, the text is waiting on your computer.",
    word: { lines: ["ıdea"], says: "idea" },
  },
  insist: {
    say: "The one thing Pingo can't do.",
    text: "No stack to go through on Sunday. Nothing to organize before you write. No notification asking where you've been. Your idea stays put, quietly, until you want it.",
    tidying: {
      folders: [
        "new",
        "new (2)",
        "read later",
        "IMPORTANT",
        "actually important",
        "ideas",
        "good ideas",
        "misc",
        "january",
        "do not delete",
      ],
      say: "A tool that needs tidying is one more chore.",
      text: [
        "Filing it on the spot is easy. The hard part is coming back months later and working out why the folder was called that.",
        "In Pingo, collections are optional. And what looks disposable today may be exactly what you're after next year, so it's kept without anyone asking what it's for.",
      ],
    },
    word: { lines: ["ınsıst"], says: "insist" },
  },
  lost: {
    back: "Back to the start",
    say: "This page got away before anyone wrote it down.",
    title: "This page is missing",
    word: { lines: ["mıs", "sing"], says: "missing" },
  },
  meta: {
    description:
      "Write on your phone and keep walking. Pingo keeps the text exactly as you wrote it, and it's waiting on your computer.",
    title: "Pingo: write it down before it's gone",
  },
  name: {
    inside: {
      items: [
        {
          link: { href: decisions.durableObjects, text: "Why Durable Objects" },
          name: "A home for each person",
          text: "Your notes live in a Cloudflare Durable Object that is yours alone, with SQLite inside. Keeping them and telling your other devices happen in the same place.",
        },
        {
          link: { href: decisions.search, text: "Why search runs in the page" },
          name: "Search that never asks the server",
          text: "The browser already has the notes it may see, so it looks through them right there. Your work browser only receives the collections you choose.",
        },
        {
          name: "Effect on both sides",
          text: "The server and the app share the same types, in Effect. When one side changes what they agreed on, the other finds out before anything ships.",
        },
        {
          name: "This page",
          text: "Astro builds the text and GSAP makes Pingo fly. Without JavaScript, the whole story is still here.",
        },
      ],
      say: "For people who like to look inside",
    },
    maker: {
      after:
        ", who wanted an inbox worth using and a good excuse to learn Cloudflare and Effect.",
      before: "Pingo was made by ",
      name: "Arthur",
    },
    say: "In Portuguese, a pingo is a small drop, or a spot of ink. Anywhere, a ping is one device calling another. And every i needs its dot. You've been looking at him this whole page.",
    word: { lines: ["pın", "go"], says: "pingo" },
  },
  note: "call aunt Lu and get the cake recipe. write it down THIS time",
  off: {
    day: [
      { at: "7:40 am", text: "You write on your phone, walking." },
      { text: "Pingo holds on to the text." },
      {
        at: "9:10 pm",
        text: "You open your computer, and it's already there.",
      },
    ],
    dayLabel: "A day in the life of the text",
    meet: "Your phone and your computer hardly ever meet.",
    noSignal:
      "No signal on the way? The text waits on your phone and moves on once you're connected again.",
    say: "When it comes, your computer is at home, fast asleep.",
    text: "To throw text straight from one device to the other, both would have to be awake at the same moment. So Pingo is an inbox. It takes the text in, keeps it and waits for you to get there.",
    word: { lines: ["off", "lıne"], says: "offline" },
  },
  pile: {
    copied: "Copied",
    find: {
      key: "Enter",
      say: "Type just the bit you remember.",
      text: [
        "The rest steps aside. Enter copies the text, and you're back to what you were doing.",
        "Accents, no accents, all caps. The search doesn't mind.",
      ],
      typed: "the cake rec",
    },
    notes: [
      "measure the kitchen window",
      "camping in july? check tent prices",
      "name of that submarine movie",
      "batteries for the remote",
      "wi-fi password at the cabin (ask)",
      "learn to bake bread",
      "good line for Caio's speech",
      "why does the sky go green before hail?",
      "give Nina her umbrella back",
      "place that fixes backpacks",
      "what if the app had sound?",
      "cat vaccine",
      "call the plumber AGAIN",
      "road trip playlist",
      "blue paint, but not that blue",
      "gift idea: the lighthouse book",
      "proofread the invitation",
      "chair that squeaks",
    ],
    say: "You open the computer for one idea. Forty others tug at your sleeve.",
    text: "You only came for the recipe. Half an hour later, you're comparing tent prices.",
    word: { lines: ["pıle"], says: "pile" },
  },
  play: {
    echo: [
      ["ıdea", "offlıne"],
      ["thıs", "thıs", "pıle"],
      ["ınvısıble"],
      ["dıtched", "ınsıst"],
    ],
    lines: {
      day: "Kept it!",
      dig: "Found it!",
      dodge: "Whoa!",
      find: "That's the one.",
      folders: "Excuse me…",
      go: "Shall we?",
      here: "Go on, write.",
      home: "Safe here.",
      inside: "I live here.",
      kept: "Saved it.",
      lost: "What was it again?",
      name: "That's me!",
      place: "Not telling.",
      same: "Didn't touch a thing.",
    },
    pause: "Stop the motion",
    recolor: "Change Pingo's color",
    resume: "Bring back the motion",
    secrets: ["Shhh.", "What notes?", "Zzz… saw nothing."],
  },
  skip: "Skip to the text",
  tag: "en",
  work: {
    allowed: [
      "agenda for thursday's meeting",
      "change the button color on the form",
    ],
    choice: "Where you are looking from",
    home: {
      label: "On your devices",
      say: "On your devices, you see everything.",
    },
    job: { label: "At work", say: "At work, only what you allowed shows up." },
    place: {
      honest:
        "What you write is encrypted on the way and encrypted on the server. It isn't end-to-end, so whoever runs the server could technically read it.",
      link: "How Pingo looks after your data",
      say: "Your work computer is no place for everything that crosses your mind.",
      text: [
        "And sometimes you can't install a thing on it. There, Pingo is a browser tab. It gets the collections you picked, and nothing else.",
        "You choose from your own device. And you can end the access from afar.",
      ],
    },
    privateNote: "gift for Bea: the lighthouse book",
    word: {
      hidden: "invisible",
      seen: { lines: ["vısi", "ble"], says: "visible" },
    },
  },
};
