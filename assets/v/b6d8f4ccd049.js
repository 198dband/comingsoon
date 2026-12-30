// The Enders band site — main app
const { useState, useEffect, useRef, useMemo } = React;
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "palette": ["#FF3D2E", "#0E0D0B", "#F4EFE6"],
  "display": "Anton",
  "density": "regular",
  "marqueeOn": true,
  "grain": true
}/*EDITMODE-END*/;

// ─── DATA ──────────────────────────────────────────────────────────────────

// The real setlist — 18 songs.
const SETLIST = [
  { title: "The Middle",         artist: "Jimmy Eat World",          year: 2001, tags: ["anthem","pop-punk"] },
  { title: "Sk8r Boi",           artist: "Avril Lavigne",            year: 2002, tags: ["pop-punk","anthem"] },
  { title: "Dammit",             artist: "Blink-182",                year: 1997, tags: ["pop-punk"] },
  { title: "Open Road Song",     artist: "Eve 6",                    year: 1998, tags: ["pop-punk","alt"] },
  { title: "Semi-Charmed Life",  artist: "Third Eye Blind",          year: 1997, tags: ["anthem","alt"] },
  { title: "Bound for the Floor",artist: "Local H",                  year: 1996, tags: ["alt","one-hit"] },
  { title: "What's Up?",         artist: "4 Non Blondes",            year: 1992, tags: ["anthem","one-hit"] },
  { title: "Miserable",          artist: "Lit",                      year: 2000, tags: ["alt","one-hit"] },
  { title: "Zombie",             artist: "The Cranberries",          year: 1994, tags: ["anthem","alt"] },
  { title: "Feel the Pain",      artist: "Dinosaur Jr.",             year: 1994, tags: ["alt"] },
  { title: "Santa Monica",       artist: "Everclear",                year: 1995, tags: ["alt","anthem"] },
  { title: "Brain Stew",         artist: "Green Day",                year: 1995, tags: ["pop-punk"] },
  { title: "Memory",             artist: "Sugarcult",                year: 2004, tags: ["pop-punk"] },
  { title: "Kiss Me",            artist: "Sixpence None the Richer", year: 1997, tags: ["slow-burn","anthem"] },
  { title: "1985",               artist: "Bowling for Soup",         year: 2004, tags: ["pop-punk","anthem"] },
  { title: "Boys of Summer",     artist: "The Ataris / Don Henley",  year: 2003, tags: ["anthem","slow-burn"] },
  { title: "All the Small Things", artist: "Blink-182",              year: 1999, tags: ["pop-punk","anthem"] },
  { title: "Bitch",              artist: "Meredith Brooks",          year: 1997, tags: ["anthem","one-hit"] },
];

const FILTERS = [
  { id:"all",        label:"All Songs" },
  { id:"anthem",     label:"Sing-Alongs" },
  { id:"pop-punk",   label:"Pop-Punk" },
  { id:"alt",        label:"Alt-Rock" },
  { id:"slow-burn",  label:"Slow Burn" },
  { id:"one-hit",    label:"One-Hit Wonders" },
];

const SHOWS_SEED = [
  { year:2026, mo:"JUN", day:"06", moNum:6,  dayNum:6,  venue:"Isabel's Backyard Birthday", city:"Private Event", time:"7:00 PM", tag:"Private",                  isBooked:true },
  { year:2026, mo:"AUG", day:"01", moNum:8,  dayNum:1,  venue:"Brigid's Bottle Shop",       city:"Edmonds, WA",   time:"7:00 PM", tag:"Photo Walk + Live Bands",  free:false },
  { year:2026, mo:"AUG", day:"04", moNum:8,  dayNum:4,  venue:"Edmonds Block Party",         city:"Edmonds, WA",   time:"TBD",     tag:"Block Party",             free:true },
];

// Shows kept in the site itself; merged with the Firebase list (same date + venue = Firebase wins).
const SITE_SHOWS = [
  { year:2027, mo:"FEB", day:"27", moNum:2, dayNum:27, venue:"Peace of Mind Brewing", city:"Lynnwood, WA", time:"Doors 7 PM · Show 8 PM", tag:"Brewery Show",
    url:"https://www.peaceofmindbrewing.com/", address:"18411 Hwy 99, Lynnwood, WA 98037", phone:"(425) 361-1584",
    mapUrl:"https://www.google.com/maps/dir/?api=1&destination=Peace%20of%20Mind%20Brewing%2C%2018411%20Hwy%2099%2C%20Lynnwood%2C%20WA%2098037" },
];
const showNum = (s) => s.year*10000 + s.moNum*100 + s.dayNum;
function withSiteShows(list){
  const extra = SITE_SHOWS.filter(x => !list.some(s => showNum(s) === showNum(x) && s.venue === x.venue));
  return [...list, ...extra].sort((a,b) => showNum(a) - showNum(b));
}

function getNextShow(shows){
  const list = (shows && shows.length) ? shows : SHOWS_SEED;
  const today = new Date();
  const n = today.getFullYear()*10000 + (today.getMonth()+1)*100 + today.getDate();
  // No fallback to a past show — if nothing upcoming, there's no "next show" to report.
  return list.find(s => s.year*10000 + s.moNum*100 + s.dayNum >= n) || null;
}

// ─── FIREBASE-BACKED SHARED STORE (voting wall + shows) ────────────────
const WALL_DB_PATH = 'wall';
const SHOWS_DB_PATH = 'shows';
const MY_VOTES_KEY = '198d_my_votes';

function wallSlug(s){ return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,''); }
function wallFbReady(){ try { const c=window.__FIREBASE_CONFIG; return !!(window.firebase && c && c.apiKey && c.databaseURL && !/PASTE|YOUR_/.test(c.apiKey)); } catch(e){ return false; } }
let __wallDb = null;
function wallGetDb(){
  if(__wallDb) return __wallDb;
  if(!wallFbReady()) return null;
  try { if(!window.firebase.apps || !window.firebase.apps.length){ window.firebase.initializeApp(window.__FIREBASE_CONFIG); } __wallDb = window.firebase.database(); return __wallDb; } catch(e){ return null; }
}
function wallReadMine(){ try { return new Set(JSON.parse(localStorage.getItem(MY_VOTES_KEY)||'[]')); } catch(e){ return new Set(); } }
function wallWriteMine(set){ try { localStorage.setItem(MY_VOTES_KEY, JSON.stringify([...set])); } catch(e){} }

function useShows(){
  const [shows, setShows] = React.useState(() => withSiteShows(SHOWS_SEED));
  React.useEffect(()=>{
    const db = wallGetDb();
    if(!db) return;
    const ref = db.ref(SHOWS_DB_PATH);
    
    const cb = ref.on('value', s=>{
      const v = s.val();
      const list = v ? Object.values(v) : SHOWS_SEED;
      setShows(withSiteShows(list));
    }, ()=>{});
    return ()=> ref.off('value', cb);
  }, []);
  return shows;
}

function isPastShow(s){
  const today = new Date();
  const n = today.getFullYear()*10000 + (today.getMonth()+1)*100 + today.getDate();
  // grayed out starting the DAY AFTER the show
  return s.year*10000 + s.moNum*100 + s.dayNum < n;
}

const SEED_REQUESTS = [
  { name: "Maddie",  artist: "Jimmy Eat World",     song: "Sweetness",              t: "2m" },
  { name: "Jordan",  artist: "Blink-182",           song: "All the Small Things",   t: "4m" },
  { name: "Sam",     artist: "Sum 41",              song: "In Too Deep",            t: "11m"},
  { name: "Priya",   artist: "Third Eye Blind",     song: "Jumper",                 t: "18m"},
  { name: "Tyler",   artist: "New Found Glory",     song: "My Friends Over You",    t: "23m"},
  { name: "Avery",   artist: "Green Day",           song: "Basket Case",            t: "31m"},
  { name: "Devon",   artist: "Smash Mouth",         song: "All Star",               t: "44m"},
  { name: "Casey",   artist: "The Killers",         song: "Mr. Brightside",         t: "1h" },
];

const SUGGEST_SEED = [
  { song:"All the Small Things",  artist:"Blink-182",            by:"@maddie",    votes:47, added:true },
  { song:"Bitch", artist:"Meredith Brooks", by:"@TheEnders", votes:6, added:true },
  { song:"Everlong",              artist:"Foo Fighters",         by:"@everyone",  votes:38 },
  { song:"Iris",                  artist:"Goo Goo Dolls",        by:"@priya_p",   votes:29 },
  { song:"One Headlight",         artist:"The Wallflowers",      by:"@dj_jordan", votes:26 },
  { song:"Basket Case",           artist:"Green Day",            by:"@tylerb",    votes:22 },
  { song:"Sweetness",             artist:"Jimmy Eat World",      by:"@avery",     votes:19 },
  { song:"Come as You Are",       artist:"Nirvana",              by:"@devon",     votes:17 },
  { song:"Interstate Love Song",  artist:"Stone Temple Pilots",  by:"@caseyy",    votes:15 },
  { song:"In Too Deep",           artist:"Sum 41",               by:"@sam.k",     votes:14 },
  { song:"My Friends Over You",   artist:"New Found Glory",      by:"@caseyy",    votes:12 },
  { song:"Buddy Holly",           artist:"Weezer",               by:"@blair",     votes:11 },
  { song:"Glycerine",             artist:"Bush",                 by:"@maddie",    votes: 9 },
  { song:"Plush",                 artist:"Stone Temple Pilots",  by:"@blair",     votes: 8 },
  { song:"Mr. Jones",             artist:"Counting Crows",       by:"@hannah",    votes: 7 },
  { song:"When I Come Around",    artist:"Green Day",            by:"@nick",      votes: 6 },
  { song:"Flagpole Sitta",        artist:"Harvey Danger",        by:"@nick",      votes: 5 },
  { song:"Semi-Charmed Life",     artist:"Third Eye Blind",      by:"@TheEnders",     votes:12, added:true },
];
const SUGGEST_KEY = '1980d_suggest_v1';

const QUOTES = [
  { text: "They played Sk8r Boi, my whole table screamed every word, the bartender cried. Ten out of ten.", who: "Hannah R.", where: "Sunset Tavern, March '26" },
  { text: "We hired them for our wedding because we wanted dance-floor chaos. We got it. Three encores.", who: "The Garcias", where: "Wedding · Bainbridge" },
  { text: "Tightest cover band in the city right now. They make 1992 feel like last week.", who: "Joel P.", where: "KEXP listener" },
];

const BOOKING_TYPES = [
  { icon:"01", h:"Private Party",      p:"Birthdays, divorce parties, backyard chaos. If 2003 was a great year for you, we're the call.", price:"From $1,800 / event" },
  { icon:"02", h:"Wedding",            p:"Ceremony + cocktail + reception. Floor killers guaranteed — dance-floor pop-punk for the friends, slow burners for the parents.", price:"From $3,200 / event", featured: true },
  { icon:"03", h:"Corporate / Brand",  p:"Clean set available (no Dammit). 1-hr or 2-hr. Happy hours, holiday parties, brand activations.", price:"From $2,400 / event" },
];

const PALETTES = [
  ["#FF3D2E", "#0E0D0B", "#F4EFE6"],  // Stage Red
  ["#F2FF3D", "#0E0D0B", "#F4EFE6"],  // Neon Yellow
  ["#6DEAFF", "#0A0E14", "#EAF4F8"],  // Ice Cyan
  ["#FF7AC6", "#100912", "#F8EEF4"],  // Hot Pink
];

const FONTS = ["Anton", "Big Shoulders Display", "Bungee"];

// ─── ICONS ─────────────────────────────────────────────────────────────────
const Arrow = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...p}><path d="M5 12h14M13 5l7 7-7 7"/></svg>;
const Play  = (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M6 4l14 8L6 20z"/></svg>;

// ─── NAV ───────────────────────────────────────────────────────────────────
function Nav({ onJump }){
  return (
    <nav className="nav">
      <div className="wrap nav-inner">
        <a href="#top" className="brand" onClick={(e)=>{e.preventDefault();onJump('top')}} aria-label="The Enders — home">
          <span className="brand-name" style={{fontFamily:"Impact, sans-serif",fontSize:22,letterSpacing:1,textTransform:"uppercase"}}>The Enders</span>
        </a>
        <div className="nav-links">
          <a href="#shows"   onClick={(e)=>{e.preventDefault();onJump('shows')}}>Shows</a>
          <a href="#suggest" onClick={(e)=>{e.preventDefault();onJump('suggest')}}>Vote</a>
          <a href="#book"    onClick={(e)=>{e.preventDefault();onJump('book')}}>Book Us</a>
        </div>
        <div className="nav-right">
          <div className="nav-social">
            <a href="https://www.instagram.com/the.enders.band" target="_blank" rel="noopener" aria-label="The Enders on Instagram">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
                <circle cx="12" cy="12" r="4"/>
                <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
              </svg>
            </a>
            <a href="https://youtube.com/@endersbandnw" target="_blank" rel="noopener" aria-label="The Enders on YouTube">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M21.8 8s-.2-1.4-.8-2c-.8-.8-1.6-.8-2-.9C16.2 5 12 5 12 5s-4.2 0-7 .1c-.4.1-1.2.1-2 .9-.6.6-.8 2-.8 2S2 9.6 2 11.2v1.5c0 1.6.2 3.2.2 3.2s.2 1.4.8 2c.8.8 1.8.8 2.3.9C6.8 19 12 19 12 19s4.2 0 7-.2c.4-.1 1.2-.1 2-.9.6-.6.8-2 .8-2s.2-1.6.2-3.2v-1.5C22 9.6 21.8 8 21.8 8zM9.7 14.5V9l5.3 2.8-5.3 2.7z"/>
              </svg>
            </a>
            <a href="#book" onClick={(e)=>{e.preventDefault();onJump('book')}} aria-label="Book The Enders">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="2"/>
                <path d="M2 7l10 7 10-7"/>
              </svg>
            </a>
          </div>
          <button className="nav-cta" onClick={()=>onJump('book')}>Book Us</button>
        </div>
      </div>
    </nav>
  );
}


// ─── HERO ──────────────────────────────────────────────────────────────────
function Hero({ onJump, marqueeOn }){
  const shows = useShows();

  return (
    <header id="top" className="hero">
      <div className="wrap">
        <div className="eyebrow">
          <span style={{display:'inline-flex',alignItems:'center',gap:10}}>
            <span className="live"></span>
            <span>{(()=>{ const n=getNextShow(shows); return n ? `Next Show \u2014 ${n.mo} ${n.day} \u00b7 ${n.venue}${n.city!=="Private Event"?", "+n.city:""}` : 'New shows announced soon'; })()}</span>
          </span>
          <span className="booking-tag">Booking — <a href="mailto:theendersnw@gmail.com">theendersnw@gmail.com</a></span>
        </div>

        <div className="hero-stack">
          <div className="hero-text">
            <span className="hero-kicker">
              <span className="bar"></span>
              Alternative Nostalgia
            </span>

            <h1 className="hero-headline">
              The pop-punk prom <em>you never went to.</em>
            </h1>

            <p className="hero-sub">
              All the songs from your old iPod Mini — louder. Pop-punk, alt-rock, and one-hit wonders,
              <b> played the way you remember them.</b> (The name? The tail end of the '90s and the early 2000s, the last great stretch of radio, CDs and iPod Minis.)
            </p>

            <div className="hero-stickers">
              <span className="sticker"><span className="ast">✦</span>The Hits Your Mom Hated</span>
              <span className="sticker"><span className="ast">✦</span>Your iPod Mini, Louder</span>
              <span className="sticker"><span className="ast">✦</span>All Chorus. No Skip.</span>
              <span className="sticker"><span className="ast">✦</span>Where the '90s End</span>
              <span className="sticker"><span className="ast">✦</span>Tuned to 2003</span>
              <span className="sticker"><span className="ast">✦</span>Karaoke With a Drummer</span>
            </div>

            <div className="hero-actions">
              <button className="btn primary" onClick={()=>onJump('shows')}>
                Upcoming Shows <Arrow/>
              </button>
              <button className="btn" onClick={()=>onJump('suggest')}>
                Vote on the Setlist
              </button>
            </div>
          </div>
          <div className="hero-logo" style={{display:'flex',justifyContent:'center',alignItems:'center'}}>
            <img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAoAAAAKACAMAAAA7EzkRAAABIFBMVEX17NUAAABDRUiSlZP78ttTVliGiolzd3dlaWo1ODs+QEM7PUH++uW3tq7IxbrZ1capqaPi3MxdYWJ9gYGiopzQzcFaXmD//v0nKzD8+9TAvrOeoJ3y6NL06tN9gH7069Ty6dP//7V6foD17NX069T17NX+19aBgX3X19f+++egnpf8+uX+/Ob/v7//zMz/qqr689v//3///+8dIScYHCP38Nj//wCqqqr58du/v7///u2eoqD79N3//+r589z/AADb27fMzMx/f3+Afnv48dvs3sYSFh0ECA/W0L7s2by/v3+qVVX/f3+q/6ratpF///9gYF6/wLfx7+FeYF8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACfRAwkAAAAYHRSTlP+AP///v/////////+/////////////wL/Cf//LU//chQD/8yMrAf/Bs//i7QEBQNPAi3//zMBA6sETf/Rao0BBwUC/20r////GwQDAgMHAv////8AAAAAAAAAAAAAAABd8ADWAAEAAElEQVR42uz9h5ojR5YlCHu4uwkX5hoIBJAZzEyKJFks0V2iq7uqZfX0zO7O7M6/+/7v8p9r5sLMBWBARKQgE183i8wMAbgfv3bFuecEd19es9e9eY3//eb+YXy9iYMLr/jN9NX3bzZ/6JdX/wq+XAIXe29HkPz9K/MK8nh6BRdf1hfnQf8j/n78BW+/oPALAFeh9/Dv//6bfzARzyDvdd6/gie8hp/x2uDQRMR/+M2///vDFxh+AeCIve8eHsy//tNrvL5+BuBtAPFr+vn/ZH7XA37tFxT+0gH48PBv3+l/efXPr7/66iuNkjh4sVesfwF+0et/fqV/7Xf/NmD/CwB/efkeQhD9yz/+MxARPHvQuxAOA/zSf/5H/RAgEt5/AeAv7NTtA89X//LNN9++cNg7Ewy//eabf/mqD8W/0PM4+CUeu99RtfHHn7799tv4w8W9rVgY42389EeqTb77JR7HvzAAog3ya/ofgC/4uNhzURgAhBQBf221gb4A8GeHvjt9c7/94euvP8ahe+lA/vrrH7613uYXAP6coPen/p5+lX9NN/uTAp8Fwjj4Ov9q9pa/APAzf/2rKTEfHl7lZk4RfMIv8/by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" alt="The Enders" width="420" height="420" style={{width:'100%',maxWidth:600,height:'auto',filter:'drop-shadow(0 12px 32px rgba(0,0,0,.55))'}} />
          </div>
        </div>

        <Marquee enabled={marqueeOn} />

        <div className="hero-stats">
          <div className="hero-stat">
            <div className="k">Based In</div>
            <div className="v">Snohomish Co.</div>
          </div>
          <div className="hero-stat">
            <div className="k">Era</div>
            <div className="v">'92 – '04</div>
          </div>
          <div className="hero-stat">
            <div className="k">Next Show</div>
            <div className="v">{(()=>{ const n=getNextShow(shows); return n ? n.mo+' '+n.day : 'TBA'; })()}</div>
          </div>
        </div>
      </div>
    </header>
  );
}

// ─── MARQUEE ───────────────────────────────────────────────────────────────
const TICKER = [
  ["DAMMIT",            "BLINK-182"],
  ["SK8R BOI",          "AVRIL LAVIGNE"],
  ["THE MIDDLE",        "JIMMY EAT WORLD"],
  ["ZOMBIE",            "THE CRANBERRIES"],
  ["1985",              "BOWLING FOR SOUP"],
  ["SEMI-CHARMED LIFE", "THIRD EYE BLIND"],
  ["BRAIN STEW",        "GREEN DAY"],
  ["KISS ME",           "SIXPENCE NONE THE RICHER"],
  ["WHAT'S UP?",        "4 NON BLONDES"],
  ["SANTA MONICA",      "EVERCLEAR"],
  ["BOYS OF SUMMER",    "THE ATARIS"],
  ["MISERABLE",         "LIT"],
  ["MEMORY",            "SUGARCULT"],
  ["OPEN ROAD SONG",    "EVE 6"],
  ["BOUND FOR THE FLOOR","LOCAL H"],
  ["FEEL THE PAIN",     "DINOSAUR JR."],
  ["ALL THE SMALL THINGS", "BLINK-182"],
  ["BITCH",             "MEREDITH BROOKS"],
];

function Marquee({ enabled }){
  if(!enabled) return null;
  return (
    <div className="marquee">
      <div className="marquee-track">
        {[0,1].map(i=>(
          <span key={i} className="marquee-loop">
            {TICKER.map(([song, band], j)=>(
              <React.Fragment key={j}>
                <span className="tk-pair">
                  <span className="tk-song">{song}</span>
                  <span className="tk-dot">·</span>
                  <span className="tk-band">{band}</span>
                </span>
                <span className="star">✦</span>
              </React.Fragment>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── THE SET ───────────────────────────────────────────────────────────────
function TheSet(){
  const [filter, setFilter] = useState("all");
  const visible = useMemo(() => {
    if(filter === "all") return SETLIST;
    return SETLIST.filter(s => s.tags.includes(filter));
  }, [filter]);

  return (
    <section id="set" className="section">
      <div className="wrap">
        <div className="section-head">
          <div>
            <div className="section-num">§ 01 — The Setlist</div>
            <h2 className="section-title"><em>All bangers.</em><br/>No filler.</h2>
          </div>
          <p className="section-desc">
            A sample of what we play. We rotate, swap, and add by request — the chorus you've been waiting for is
            probably already in the set. Filter by mood.
          </p>
        </div>

        <div className="setlist-toolbar">
          <div className="filters">
            {FILTERS.map(f =>
              <button
                key={f.id}
                className={"filter" + (filter===f.id ? " on" : "")}
                onClick={()=>setFilter(f.id)}
              >{f.label}</button>
            )}
          </div>
        </div>

        <div className="setlist">
          {visible.map((s,i) => {
            const realIdx = SETLIST.indexOf(s);
            const primaryTag = s.tags[0];
            return (
              <div key={s.title} className="song">
                <div className="song-num">{String(realIdx+1).padStart(2,'0')}</div>
                <div>
                  <div className="song-title">{s.title}</div>
                  <div className="song-artist">
                    <span>{s.artist}</span>
                    {s.year && <span className="yr">{s.year}</span>}
                  </div>
                </div>
                <div className="song-tag">{primaryTag}</div>
              </div>
            );
          })}
        </div>

        <div className="full-set-cta">
          <div>
            <b>Don't see your favorite?</b>
            <span>We take requests — most of the time.</span>
          </div>
          <button className="btn primary" onClick={()=>{
            const el = document.getElementById('request');
            if(el) el.scrollIntoView({behavior:'smooth', block:'start'});
          }}>Request a Song <Arrow/></button>
        </div>
      </div>
    </section>
  );
}

// ─── SHOWS ─────────────────────────────────────────────────────────────────
function Shows(){
  const shows = useShows();
  const [going, setGoing] = useState({});
  const toggle = (i) => setGoing(g => ({...g, [i]: !g[i]}));
  return (
    <section id="shows" className="section">
      <div className="wrap">
        <div className="section-head">
          <div>
            <div className="section-num">§ 02 — On Stage</div>
            <h2 className="section-title">Where we're<br/><em>playing next.</em></h2>
          </div>
          <p className="section-desc">
            Come early, stay late, sing badly.
          </p>
        </div>
        <div className="shows">
          {shows.map((s,i)=>(
            <div key={i} className={"show" + (isPastShow(s) ? " past" : "")}>
              <div className="show-date">
                <span className="mo">{s.mo}</span>{s.day}
              </div>
              <div>
                <div className="show-venue">{s.url ? <a href={s.url} target="_blank" rel="noopener" style={{color:'inherit',textDecoration:'underline',textUnderlineOffset:'4px'}}>{s.venue} ↗</a> : s.venue}</div>
                <div className="show-city">{s.address || s.city}</div>
                {(s.mapUrl || s.phone) && (
                  <div className="show-city" style={{display:'flex',flexWrap:'wrap',gap:'0 18px'}}>
                    {s.mapUrl && <a href={s.mapUrl} target="_blank" rel="noopener" style={{color:'var(--accent)',textDecoration:'underline',textUnderlineOffset:'3px',padding:'6px 0'}}>Get directions ↗</a>}
                    {s.phone && <a href={'tel:+1' + s.phone.replace(/\D/g,'')} style={{color:'inherit',padding:'6px 0'}}>{s.phone}</a>}
                  </div>
                )}
              </div>
              <div className="show-time">{s.time}</div>
              <div className={"show-tag" + (s.free ? " free" : "")}>{s.tag}</div>
              {s.isBooked ? (
                <span className="show-rsvp" style={{borderColor:'var(--line)', color:'var(--muted)', cursor:'default'}}>Private</span>
              ) : (
                <button
                  className={"show-rsvp" + (going[i] ? " going" : "")}
                  onClick={()=>toggle(i)}
                >
                  {going[i] ? "I'm In ✓" : "I'm Going"}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── BOOK US ───────────────────────────────────────────────────────────────
function Book({ onJump }){
  const [form, setForm] = React.useState({ name:"", email:"", kind:"Wedding", date:"", time:"", budget:"", songs:"", details:"" });
  const [sent, setSent] = React.useState(false);
  const [sendError, setSendError] = React.useState(false);
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const submit = (e) => {
    e.preventDefault();
    if(!form.name || !form.email) return;
    setSendError(false);
    const db = wallGetDb();
    if(!db){ setSendError(true); return; }
    db.ref('bookings').push({ ...form, t: Date.now(), side: 'dark' })
      .then(()=> setSent(true))
      .catch(()=> setSendError(true));
  };
  return (
    <section id="book" className="section">
      <div className="wrap">
        <div className="section-head">
          <div>
            <div className="section-num">§ 03 — Book Us</div>
            <h2 className="section-title">Hire the band.<br/><em>Throw a better party.</em></h2>
          </div>
          <p className="section-desc">
            Backyards, BBQs, block parties, breweries, weddings, rooftops, one divorce party — <b>we'll play anywhere.</b> We bring our own
            gear, our own energy, and the songs people actually want to dance to.
          </p>
        </div>

        <div className="booking-grid">
          {BOOKING_TYPES.map((g,i) => (
            <div key={i} className={"gig" + (g.featured ? " featured" : "")}>
              {g.featured && <div className="gig-badge">Most Booked</div>}
              <div className="gig-icon">{g.icon}</div>
              <h3>{g.h}</h3>
              <p>{g.p}</p>
            </div>
          ))}
        </div>

        <div className="book-form-wrap">
          <div className="book-form-intro">
            <h3>Tell us about your event.</h3>
            <p>Event type, date, time, the songs you want to hear, and your budget. We'll come back within 48 hours with a sample set tailored to your crowd.</p>
          </div>
          {sent ? (
            <div className="book-sent">
              <div className="book-sent-mark">★</div>
              <h4>Got it, {form.name.split(' ')[0] || 'thanks'}.</h4>
              <p>We'll reply within 48 hours with a quote and a sample set for your {form.kind.toLowerCase()}{form.date ? ' on ' + form.date : ''}.</p>
              <button className="btn" onClick={()=>setSent(false)}>Send another</button>
            </div>
          ) : (
          <form className="request-form" onSubmit={submit}>
            <div className="field-row">
              <div className="field">
                <label>Your Name</label>
                <input value={form.name} onChange={set('name')} placeholder="Maddie R." />
              </div>
              <div className="field">
                <label>Email</label>
                <input type="email" value={form.email} onChange={set('email')} placeholder="you@email.com" />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Event Type</label>
                <input value={form.kind} onChange={set('kind')} placeholder="Wedding / Private Party / Corporate" />
              </div>
              <div className="field">
                <label>Budget</label>
                <input value={form.budget} onChange={set('budget')} placeholder="Ballpark is fine" />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Event Date</label>
                <input value={form.date} onChange={set('date')} placeholder="Aug 23, 2026" />
              </div>
              <div className="field">
                <label>Start Time</label>
                <input value={form.time} onChange={set('time')} placeholder="7:00 PM" />
              </div>
            </div>
            <div className="field">
              <label>Songs You Want to Hear</label>
              <input value={form.songs} onChange={set('songs')} placeholder="Everlong, Mr. Brightside, Iris…" />
            </div>
            <div className="field">
              <label>Anything Else — Venue, Headcount, Vibe</label>
              <input value={form.details} onChange={set('details')} placeholder="Backyard, ~60 people, outdoor, golden hour…" />
            </div>
            <div className="submit-row">
              <span className="submit-note">We reply within 48 hours · theendersnw@gmail.com</span>
              <button type="submit" className="btn primary">Send Inquiry <Arrow/></button>
            </div>
            {sendError && <p style={{margin:'8px 0 0', color:'var(--accent)', fontSize:13}}>Something went wrong — email us directly at theendersnw@gmail.com.</p>}
          </form>
          )}
        </div>
      </div>
    </section>
  );
}

// ─── QUOTES ────────────────────────────────────────────────────────────────
function Quotes(){
  return (
    <section id="quotes" className="section">
      <div className="wrap">
        <div className="section-head">
          <div>
            <div className="section-num">§ 04 — On Record</div>
            <h2 className="section-title">What people<br/><em>actually say.</em></h2>
          </div>
          <p className="section-desc">
            Receipts from venues, brides, grooms, and the occasional stranger on the dance floor.
          </p>
        </div>
        <div className="quotes">
          {QUOTES.map((q,i)=>(
            <div key={i} className="quote">
              <div className="quote-mark">"</div>
              <p>{q.text}</p>
              <div className="quote-meta">
                <b>{q.who}</b>
                {q.where}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── REQUEST ───────────────────────────────────────────────────────────────
function Request(){
  const [form, setForm]    = useState({ name:"", artist:"", song:"" });
  const [submitted, setSub]= useState(false);
  const [recent, setRecent]= useState(SEED_REQUESTS);
  const [highlightIdx, setHi] = useState(null);

  const change = (k) => (e) => setForm(f => ({...f, [k]: e.target.value}));

  const submit = (e) => {
    e.preventDefault();
    if(!form.name || !form.artist || !form.song) return;
    const entry = { ...form, t: "just now" };
    setRecent(r => [entry, ...r].slice(0, 8));
    setHi(0);
    setSub(true);
  };

  const reset = () => {
    setSub(false);
    setForm({ name:"", artist:"", song:"" });
    setTimeout(()=>setHi(null), 800);
  };

  return (
    <section id="request" className="section">
      <div className="wrap">
        <div className="section-head">
          <div>
            <div className="section-num">§ 05 — Audience Booth</div>
            <h2 className="section-title">Request<br/>a <em>song.</em></h2>
          </div>
          <p className="section-desc">
            Drop a song and we'll add it to the list for the next show. If it's in our wheelhouse (90s/00s alt &
            pop-punk), we'll learn it. If not, we'll fake it convincingly.
          </p>
        </div>

        <div className="request-grid">
          <div>
            {!submitted ? (
              <form className="request-form" onSubmit={submit}>
                <div className="field">
                  <label>Your Name</label>
                  <input value={form.name}   onChange={change('name')}   placeholder="Maddie" />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Artist</label>
                    <input value={form.artist} onChange={change('artist')} placeholder="Jimmy Eat World" />
                  </div>
                  <div className="field">
                    <label>Song</label>
                    <input value={form.song}   onChange={change('song')}   placeholder="Sweetness" />
                  </div>
                </div>
                <div className="submit-row">
                  <button className="btn primary" type="submit">Send Request <Arrow/></button>
                  <span className="submit-note">No bagpipes. No “Wonderwall.” Probably no Nickelback.</span>
                </div>
              </form>
            ) : (
              <div className="success">
                <div className="success-title">Got it. ✦</div>
                <div className="success-body">
                  Thanks, <b>{form.name}</b> — "{form.song}" by {form.artist} is on the list.
                  Come catch it live.
                </div>
                <button onClick={reset}>Send Another</button>
              </div>
            )}
          </div>

          <div className="request-feed">
            <div className="feed-head">
              <h4>Recent Requests</h4>
              <span className="live-dot">Live</span>
            </div>
            <div className="feed">
              {recent.map((r,i)=>(
                <div key={i + r.song + r.t} className={"feed-row" + (i===highlightIdx ? " new" : "")}>
                  <div className="feed-num">{String(i+1).padStart(2,'0')}</div>
                  <div className="feed-song">
                    "{r.song}" <span className="by">— {r.artist}</span>
                  </div>
                  <div className="feed-meta">{r.t} · {r.name}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── SUGGEST A SONG (Firebase-backed voting wall) ─────────────────────
// Wall songs now in the set. Marked here because the wall's "added" flag is locked in the database.
const IN_SET = ['all-the-small-things-blink-182', 'bitch-meredith-brooks'];
function markInSet(map){
  const m = {...map};
  IN_SET.forEach(id => { if(m[id]) m[id] = {...m[id], added:true}; });
  return m;
}

function wallSeedMap(){
  const m = {};
  SUGGEST_SEED.forEach((it,i)=>{ const id = wallSlug(it.song+'--'+it.artist); m[id] = { song:it.song, artist:it.artist, by:it.by||'@TheEnders', submittedBy:it.submittedBy||it.by||'@TheEnders', anonymous:it.anonymous||false, votes:it.votes||0, added:it.added||false, visible:it.visible!==false, order:i }; });
  return m;
}

function SuggestSong(){
  const [data, setData] = useState(wallSeedMap);
  const [mine, setMine] = useState(wallReadMine);
  const FORM_DEFAULTS = {song:'', artist:'', by:'', anonymous:false, notifyOnAdd:true, notifyEmail:''};
  const [form, setForm] = useState(FORM_DEFAULTS);
  const [added, setAdded] = useState(null);

  useEffect(() => {
    const db = wallGetDb();
    if(!db) return;
    const ref = db.ref(WALL_DB_PATH);
    
    const cb = ref.on('value', s=> setData(markInSet(s.val()||wallSeedMap())), ()=>{});
    return () => ref.off('value', cb);
  }, []);

  const items = useMemo(()=> Object.keys(data).map(id=>({ id, ...data[id], voted: mine.has(id) })).filter(it => it.visible !== false), [data, mine]);
  const sorted = useMemo(() => [...items].sort((a,b) => (b.added?1:0)-(a.added?1:0) || b.votes - a.votes || (a.order||0)-(b.order||0)), [items]);

  const toggle = (id) => {
    if(!data[id]){
      // Stale reference to a song that's been renamed/removed since this page loaded — don't
      // resurrect a ghost entry. Just clear it from "my votes" so it stops being offered.
      if(mine.has(id)){ const next = new Set(mine); next.delete(id); setMine(next); wallWriteMine(next); }
      return;
    }
    const has = mine.has(id); const next = new Set(mine);
    if(has) next.delete(id); else next.add(id);
    setMine(next); wallWriteMine(next);
    const db = wallGetDb();
    if(db){ db.ref(WALL_DB_PATH+'/'+id+'/votes').transaction(v=> Math.max(0,(v||0)+(has?-1:1))); }
    else { setData(prev=>{ const n={...prev}; if(n[id]) n[id]={...n[id], votes: Math.max(0,(n[id].votes||0)+(has?-1:1))}; return n; }); }
  };

  const submit = (e) => {
    e.preventDefault();
    if(!form.song.trim() || !form.artist.trim()) return;
    if(form.notifyOnAdd && !form.notifyEmail.trim()) return;
    const id = wallSlug(form.song.trim()+'--'+form.artist.trim());
    if(data[id]){
      if(!mine.has(id)) toggle(id);
      setAdded(form.song + ' already suggested — voted!');
      setForm(FORM_DEFAULTS);
      setTimeout(()=>setAdded(null),3000);
      return;
    }
    const submittedBy = form.by.trim() || '@anon';
    const entry = {
      song:form.song.trim().slice(0,120), artist:form.artist.trim().slice(0,120), by:submittedBy.slice(0,60), submittedBy:submittedBy.slice(0,60), anonymous:!!form.anonymous,
      notifyOnAdd:!!form.notifyOnAdd,
      votes:1, added:false, visible:false, order: Object.keys(data).length,
    };
    const next = new Set(mine); next.add(id); setMine(next); wallWriteMine(next);
    const db = wallGetDb();
    if(db){ const _em = form.notifyOnAdd ? form.notifyEmail.trim().slice(0,200) : ''; db.ref(WALL_DB_PATH+'/'+id).set(entry).then(()=>{ if(_em) db.ref('wallNotify/'+id).push({ email:_em, t: Date.now() }).catch(()=>{}); }).catch(()=>{}); }
    else { setData(prev=>({...prev, [id]: entry})); }
    setAdded(form.song.trim());
    setForm(FORM_DEFAULTS);
    setTimeout(()=>setAdded(null), 3500);
  };

  return (
    <section id="suggest" className="section">
      <div className="wrap">
        <div className="section-head">
          <div>
            <div className="section-num">§ 06 — Suggest a Song</div>
            <h2 className="section-title">Vote on what we<br/><em>play next.</em></h2>
          </div>
          <p className="section-desc">
            Top vote-getters get added to the next run of shows. One vote per song per visitor.
            Add your own — we check this before every rehearsal.
          </p>
        </div>

        <div className="suggest-grid">
          {sorted.map(it => (
            <div key={it.id} className={'suggest-card' + (it.added ? ' added' : '')}>
              <div className="suggest-rank">{it.added ? '★' : String(sorted.filter(x=>!x.added).indexOf(it)+1).padStart(2,'0')}</div>
              <div className="suggest-info">
                <div className="suggest-song">{it.song}</div>
                <div className="suggest-artist">— {it.artist}</div>
              </div>
              {it.added ? (
                <div className="suggest-added" aria-label="Added to the set">
                  <span className="suggest-added-stamp">✓ Added to the set</span>
                  <span className="suggest-added-count">{it.votes} votes · voting closed</span>
                </div>
              ) : (
                <button
                  className={'suggest-vote' + (it.voted ? ' voted' : '')}
                  onClick={()=>toggle(it.id)}
                  aria-label={'Vote for ' + it.song}
                >
                  <svg viewBox="0 0 12 10" fill="currentColor" width="10" height="10"><path d="M6 0L12 10H0z"/></svg>
                  <span>{it.votes}</span>
                </button>
              )}
            </div>
          ))}
        </div>

        <form className="suggest-form" onSubmit={submit}>
          <div className="field">
            <label>Song Title</label>
            <input value={form.song} onChange={e=>setForm(f=>({...f,song:e.target.value}))} placeholder="Everlong" />
          </div>
          <div className="field">
            <label>Artist</label>
            <input value={form.artist} onChange={e=>setForm(f=>({...f,artist:e.target.value}))} placeholder="Foo Fighters" />
          </div>
          <div className="field">
            <label>Your name</label>
            <input value={form.by} onChange={e=>setForm(f=>({...f,by:e.target.value}))} placeholder="@yourname" />
          </div>
          <label className="suggest-anon">
            <input type="checkbox" checked={form.anonymous} onChange={e=>setForm(f=>({...f,anonymous:e.target.checked}))} />
            <span>Post anonymously</span>
          </label>
          <label className="suggest-anon">
            <input type="checkbox" checked={form.notifyOnAdd} onChange={e=>setForm(f=>({...f,notifyOnAdd:e.target.checked}))} />
            <span>Notify me if this song gets added to the set</span>
          </label>
          {form.notifyOnAdd && (
            <div className="field">
              <label>Email for notification</label>
              <input type="email" required value={form.notifyEmail} onChange={e=>setForm(f=>({...f,notifyEmail:e.target.value}))} placeholder="you@email.com" />
            </div>
          )}
          <button className="btn primary" type="submit">Submit <Arrow/></button>
        </form>
        {added && (
          <div className="suggest-confirm">
            {added.includes('already') ? added : `“${added}” added. We’ll check it out.`}
          </div>
        )}
      </div>
    </section>
  );
}

// ─── WATCH ─────────────────────────────────────────────────────────────────
const VIDEOS = [
  { ttl: "1985 — Live at Sunset", meta: "MAR 2026 · COVER", big: true },
  { ttl: "Dammit",                meta: "BLINK-182" },
  { ttl: "Sk8r Boi",              meta: "AVRIL LAVIGNE" },
  { ttl: "Zombie",                meta: "THE CRANBERRIES" },
  { ttl: "Soundcheck Chaos",      meta: "BTS · 90s" },
  { ttl: "Boys of Summer",        meta: "THE ATARIS · ENCORE" },
];

function Watch(){
  return (
    <section id="watch" className="section">
      <div className="wrap">
        <div className="section-head">
          <div>
            <div className="section-num">§ 06 — Watch</div>
            <h2 className="section-title">See us<br/><em>live.</em></h2>
          </div>
          <p className="section-desc">
            Clips from recent shows. Subscribe on YouTube — we drop new sets after every run.
          </p>
        </div>

        <div className="watch-grid">
          {VIDEOS.map((v,i)=>(
            <a key={i} className={"video" + (v.big ? " video-big" : "")}
               href="https://youtube.com/@endersbandnw" target="_blank" rel="noopener"
               style={v.big ? {gridRow:'span 2', gridColumn:'span 1'} : null}>
              <div className="ph-stripes"></div>
              <div className="play"><Play/></div>
              <div>
                <div className="ttl">{v.ttl}</div>
                <div className="meta">{v.meta}</div>
              </div>
            </a>
          ))}
        </div>

        <div className="watch-cta">
          <div className="lhs">
            <b>@endersbandnw on YouTube</b>
            <span>Full sets · New clips monthly</span>
          </div>
          <a className="btn primary" href="https://youtube.com/@endersbandnw" target="_blank" rel="noopener">
            Subscribe <Arrow/>
          </a>
        </div>
      </div>
    </section>
  );
}

// ─── FOOTER ────────────────────────────────────────────────────────────────
function Footer(){
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [subError, setSubError] = useState(false);
  const onSub = (e) => {
    e.preventDefault();
    if(!email.includes("@")) return;
    setSubError(false);
    const db = wallGetDb();
    if(!db){ setSubError(true); return; }
    db.ref('mailinglist').push({ email, t: Date.now(), side: 'dark' })
      .then(()=> setDone(true))
      .catch(()=> setSubError(true));
  };

  return (
    <footer id="contact" className="footer">
      <div className="wrap">

        <div className="footer-grid">
          <div>
            <h5>Mailing List</h5>
            <p style={{margin:'0 0 16px', color:'var(--cream-dim)', fontSize:14, lineHeight:1.5, maxWidth:'30ch'}}>
              One email a month. Show dates, new clips, the occasional setlist spoiler.
            </p>
            <form className={"signup" + (done ? " done" : "")} onSubmit={onSub}>
              <input
                type="email"
                placeholder={done ? "Subscribed ✓ See you at the show." : "you@email.com"}
                value={done ? "" : email}
                disabled={done}
                onChange={(e)=>setEmail(e.target.value)}
              />
              {!done && <button type="submit">Join</button>}
            </form>
            {subError && <p style={{margin:'8px 0 0', color:'var(--accent)', fontSize:13}}>Something went wrong — try again in a bit.</p>}
          </div>
          <div>
            <h5>Follow</h5>
            <ul>
              <li><a href="https://youtube.com/@endersbandnw"  target="_blank" rel="noopener">YouTube ↗</a></li>
              <li><a href="https://www.instagram.com/the.enders.band" target="_blank" rel="noopener">Instagram ↗</a></li>
              <li><a href="mailto:theendersnw@gmail.com">Email ↗</a></li>
            </ul>
          </div>
          <div>
            <h5>Pages</h5>
            <ul>
              <li><a href="#shows">Shows</a></li>
              <li><a href="#suggest">Vote on Songs</a></li>
              <li><a href="#book">Book Us</a></li>
            </ul>
          </div>
          <div>
            <h5><a href="#book" style={{color:'inherit', textDecoration:'none'}}>Booking</a></h5>
            <ul>
              <li style={{fontWeight:500}}>Weddings · Bars · Private</li>
              <li><a href="#book" style={{fontFamily:'var(--mono)', fontSize:13, color:'var(--cream-dim)'}}>theendersnw@gmail.com</a></li>
              <li style={{color:'var(--muted)', fontSize:13}}>Reply within 48 hours</li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© 2026 The Enders · Snohomish County, WA · Alternative nostalgia, played loud</span>
          <span>✦ ✦ ✦</span>
        </div>
      </div>
    </footer>
  );
}

// ─── BACK TO TOP ────────────────────────────────────
function BackToTop(){
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 700);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <button
      className={"back-top" + (show ? " show" : "")}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Back to top"
    >
      <span className="bt-arrow">↑</span> Top
    </button>
  );
}

// ─── ROOT ──────────────────────────────────────────────────────────────────
function App(){
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);

  useEffect(() => {
    const root = document.documentElement;
    const [accent, ink, cream] = t.palette;
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-ink', ink);
    root.style.setProperty('--ink', ink);
    root.style.setProperty('--cream', cream);
    root.style.setProperty('--ink-2', mix(ink, cream, 0.06));
    root.style.setProperty('--ink-3', mix(ink, cream, 0.12));
    root.style.setProperty('--cream-dim', mix(cream, ink, 0.22));
    root.style.setProperty('--muted', mix(cream, ink, 0.45));
    root.style.setProperty('--line', toAlpha(cream, .12));
    root.style.setProperty('--line-strong', toAlpha(cream, .28));
    root.style.setProperty('--display', `"${t.display}", Impact, sans-serif`);

    const pad = t.density === 'compact' ? '64px' : t.density === 'comfy' ? '128px' : '96px';
    document.querySelectorAll('.section').forEach(s => {
      s.style.paddingTop = pad;
      s.style.paddingBottom = pad;
    });
  }, [t]);

  useEffect(() => {
    let el = document.getElementById('grain-style');
    if(!el){ el = document.createElement('style'); el.id='grain-style'; document.head.appendChild(el); }
    el.textContent = t.grain ? '' : 'body::before{display:none !important}';
  }, [t.grain]);

  const jump = (id) => {
    if(id === 'top'){ window.scrollTo({top:0, behavior:'smooth'}); return; }
    const el = document.getElementById(id);
    if(el){
      const y = el.getBoundingClientRect().top + window.scrollY - 56;
      window.scrollTo({top:y, behavior:'smooth'});
    }
  };

  return (
    <>
      <Nav onJump={jump} />
      <Hero onJump={jump} marqueeOn={t.marqueeOn} />
      <Shows />
      <SuggestSong />
      <Book onJump={jump} />
      <Footer />
      <BackToTop />

      <TweaksPanel title="Tweaks">
        <TweakSection label="Palette" />
        <TweakColor
          label="Theme"
          value={t.palette}
          options={PALETTES}
          onChange={(v)=>setTweak('palette', v)}
        />
        <TweakSection label="Typography" />
        <TweakSelect
          label="Display font"
          value={t.display}
          options={FONTS}
          onChange={(v)=>setTweak('display', v)}
        />
        <TweakSection label="Layout" />
        <TweakRadio
          label="Density"
          value={t.density}
          options={['compact','regular','comfy']}
          onChange={(v)=>setTweak('density', v)}
        />
        <TweakToggle
          label="Marquee"
          value={t.marqueeOn}
          onChange={(v)=>setTweak('marqueeOn', v)}
        />
        <TweakToggle
          label="Film grain"
          value={t.grain}
          onChange={(v)=>setTweak('grain', v)}
        />
      </TweaksPanel>
    </>
  );
}

// ─── HELPERS ───────────────────────────────────────────────────────────────
function hexToRgb(hex){
  const h = hex.replace('#','');
  const n = parseInt(h.length===3 ? h.split('').map(c=>c+c).join('') : h, 16);
  return { r:(n>>16)&255, g:(n>>8)&255, b:n&255 };
}
function mix(a, b, t){
  const ca = hexToRgb(a), cb = hexToRgb(b);
  const r = Math.round(ca.r + (cb.r - ca.r) * t);
  const g = Math.round(ca.g + (cb.g - ca.g) * t);
  const bl= Math.round(ca.b + (cb.b - ca.b) * t);
  return `rgb(${r},${g},${bl})`;
}
function toAlpha(hex, a){
  const c = hexToRgb(hex);
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
