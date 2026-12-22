// Filters that keep puzzle words clean: no proper nouns, profanity, web boilerplate or abbreviations.
// Used by build-words.ts. Review the printed "audit" output after changing anything here.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const words = (s: string) => s.split(/\s+/).filter(Boolean);

// First names that are ALSO ordinary words — allowed through the name filter.
export const NAME_OK = new Set(
  words(`will page free may any see web price had read way car even link case care north law art man job west
  say cart park red field court major star land early miles else rock far bank town brand base king cash bay port bar cross hope win hill
  happy hall kit boy son ring wood fee min fair saw trip worth grant fan pet royal skip forest chance palm fields wait rose rich faith carry
  bear row bird hunter sky dot angel bell lane lock storm mile gray rice boot shell chip pearl grace bone honor pen joy lay deck temple
  grove pat yard mayor ward glad wake wells lucky candy hunt mill clay glory rod cherry wash noble pace dawn doll reed ban temp trace lion
  cookie cord amber camel chase ruby haven rocky mart tan salmon sunny mason olive fancy coral bee bride rip chick bat booth marina berry
  deny ivory worthy ham buck dare merry jade velvet moss lance wit daisy marsh bent brook granny barn bald dame herb fin belle bunny keen
  jewel teddy nil gale cliff heath holly mercy hart kitty ware willow honey doe sol glen gene dale drew duke ash easter lane bond gun
  ford cook`),
);

// Proper nouns, places, brands, abbreviations, web boilerplate, interjections/fragments that are not good puzzle words.
export const EXTRA_JUNK = new Set(
  words(`
  jews jew john matt brad jake dean ben ron roy ray dan sam tim tom jim joe bob bill rob ken ian ed al alan ann
  david james paul robert george thomas peter martin mike jack chris steve scott jesus harry dave frank kelly
  austin andrew joseph brian davis daniel henry eric taylor tony kevin jordan edward howard adam sarah clark gary
  jason jose jane kim bruce simon moore nick anne ryan susan adams alex roman morgan andy hilton wayne harris larry
  steven greg roger lisa nelson sean kent arthur walker gordon phil kerry keith linda ross anna maria terry jerry
  rick laura fred billy craig johnny nancy carter marc karen albert jimmy graham samuel wright barry warren marie
  dennis philip parker cooper carl ralph warner morris amy aaron murray neil robin sharon carol sue pierre norton
  gates brad juan turner todd doug rogers monica cole lynn norman justin rachel ted sandy joel perry salem luke
  julie pete janet penn helen chuck brooks newton blair vic victor mario tommy oliver chad josh powell bobby stuart
  ali monroe jeremy katie colin lauren ashley ruth arnold emily mag elvis martha jamie sara joan bryan jacob randy
  carlos donna eddie harvey leo glenn burton troy nicole carey danny lloyd ellis julia karl amanda tyler ellen
  duncan floyd ronald holmes shaw darwin judy milton sandra penny gui porter kay earl diane andrea bailey eugene
  joshua aurora una clarke ada claire devon helena marion betty lucas harper marcus diana pamela jesse rand kathy
  chen emma eva chan beth kai dom jill lucia harold nathan cos lucy hans vernon leslie ana luis leone hugh luther
  palmer annie derek harley walt dana curtis uri jenny yale louise kenny owen angela liz edgar allan leon tracy
  calvin wendy eden reid rosa cindy chevy isa levy dylan burke mic kyle clara hayes moses julian pam wesley stan
  logan casey lou fraser blake dee travis forbes mae mel gerald joyce marco isaac erik mia carlo bryant carmen ira
  meyer gage barbie kurt roland michel kirk wiley myrtle hugo ricky robbie lil mac max van des del den der von con
  dev lib perl fax ave diego dallas denver sydney costa israel asia geneva york april june august jan feb mar apr
  jul aug sep sept oct nov dec monday friday sunday jean mary smith kitty meta rica nike audi cad val ham lee
  gay
  usa uk tx ca ny nj fl md pa pc cd dvd pdf url www org com net gov edu int ive ill bbc cnn inc ltd ment mem est soc doc
  docs mods inro ingo elt els ins tha dis ala ing mls null html http https xml css php jpg gif png mp3 faq api sql
  yahoo texas china india japan spain paris wales lewis jones hong vegas java linux cisco intel adobe honda canon visa oscar congo chile
  dover mali niger fuji xerox mars swiss greek dutch welsh euro euros emacs cohen acer lang dans soma para sans mer hart hist diff diffs conf
  comm devel anti voip info pics vids libs bool norm ebook anime booty thong butts craps keno bras johns thee thou kinda gonna wanna gotta
  cant whats thru oops ciao okay yeah mini micro macro semi inter trans ultra ahem aids gamma sigma omega delta alpha beta theta theta
  usa eur gbp amd ibm hbo nba nfl nhl fbi cia nasa nato asap diy faq rss seo mpg mph fax pda tba vip cds dvds gps sms mms cpu gpu ram rom
  hawaii york texas utah ohio iowa idaho maine miami boston dallas paris rome tokyo seoul cairo delhi dubai
  africa europe asia asian euro arab arabic latin hindu jewish islam muslim bible quran
  gods godly topic comp prep exec spec specs demo edit mods
  login blog blogs wiki www ebay itunes email emails online click links link homepage sitemap webcam
  tion ness ment ings ers ing edu ect esp gmt pst est cst utc isbn nbsp amp lol omg wtf btw
`),
);

const SOFT = new Set(
  words(`ass hell damn crap butt bum hole poop pee wee rear sex sexy nude strip bra bras tit tits boob boobs
  drug drugs gay lust kill killed dead death die dies naked kiss kinky fetish adult rape porn escort`),
);

// Mild or crude words: still accepted as moves (see SOFT above), but never a puzzle start/goal and never on a shown best route.
export const MILD = new Set([
  ...SOFT,
  ...words(`hell hells damn damns damned bloody balls butt butts bum bums crap crappy suck sucks sucked poop pooped poo pooed
    fart farts boob boobs tit tits knob turd prick snatch vagina fanny busty nude nudes nudist nudism nudity sex sexy porn rape
    rapes lust kinky voyeur escort strip strips rear hole holes pee peed wee kiss kisses kissed kill kills killed dead death die
    dies naked nipple bastard`),
]);

let profane: string[] = [];
try {
  profane = (require("profane-words") as string[]).filter((w) => /^[a-z]{3,6}$/.test(w));
} catch {}
// Everything profane is kept out of puzzles; only the strongest is removed from the accepted-move dictionary.
export const PROFANE = new Set(profane);
for (const w of words(
  `sex sexy nude porn kinky fetish lust rape naked kiss adult escort drug drugs kill killed dead death die dies`,
))
  PROFANE.add(w);
// Slurs and junk that the SCOWL merge in build-words.ts lets in; never accepted as moves.
const SCOWL_JUNK =
  words(`coon poofs wanks wanked rapers ciaos coccis fracks mys cox ssh pwn pwned pwning pwns yer outta mkay lemme
  anons guvnor peepbo tippex pseudy toyboy wadge wadges vulvae`);
export const DICT_BLOCK = new Set([...PROFANE, ...SCOWL_JUNK].filter((w) => !SOFT.has(w)));

let names = new Set();
try {
  const m = require("@stdlib/datasets-male-first-names-en"),
    f = require("@stdlib/datasets-female-first-names-en");
  names = new Set([...m(), ...f()].map((x) => x.toLowerCase()));
} catch {}
export const NAMES = names;

/** True if `w` is fit to be a puzzle start/goal or a hint-route word. */
export function isPuzzleWord(w: string): boolean {
  if (EXTRA_JUNK.has(w) || PROFANE.has(w) || MILD.has(w)) return false;
  if (NAMES.has(w) && !NAME_OK.has(w)) return false;
  return true;
}

// Interjections, slang fragments, foreign words and names that the subtitle-frequency list lets into KNOWN (the "recognisable words" tier).
// They are still accepted as moves; they just never appear on a puzzle's best path or decide a puzzle.
export const KNOWN_JUNK = new Set(
  words(`
  huh ain hmm ooh aah yep shh ugh nah heh gee erm yup woo yay jin han wha tae aha raj bam lex hoo doo cha hah yah umm jai mam duh goa guv
  tis tai oof ops cuz pow tsk loo bah ere yin goo tao cee hup moo hae sai gon wai ren qin taj moi tux tak cor mak bey rin tat tor gob hun
  coz sha yeh ich lux hye hap hes suk dah rai moz dae rah oop auf ach zee luv ono nim hos kam tig sos mun hao roo pol hoi yon ish sac bok
  sou yuk lor lum mor ria vee oye meh nos wiz roc mir oda hep lis pus ake rei mes arf oxy doh ama ans sae faa reb fer jus dei haw fie nae
  oft pax nom owt yow noo lac ged uns mis als pom gul som sei och lar nas oot nee ani zig gio nie mee evo aga ell tau pap bub cid eta ifs
  git lam col ide hon fil les oles pol alt
  whoa mama papa nope gosh heck ouch jeez maya hiya argh whew psst mwah phew pfft hath doth heil kang khan ming shan ling baba jedi raja
  tung bach babu sora huck ames prem perp cain bhai turk ting frau bein bien mein hast geez coco luna vega
  sen wen bon bod dow til sic mas los hors lire sade ares bates
`),
);
