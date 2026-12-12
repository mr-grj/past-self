/* PAST SELF — deployment config. Edit this file per distribution channel. */
window.PS_CONFIG = {
  // Which ad/portal SDK to use:
  //   'auto'        -> detect by hostname (crazygames / poki), otherwise 'none'
  //   'crazygames'  -> CrazyGames HTML5 SDK v3 (free, revenue share)
  //   'poki'        -> Poki SDK v2 (free, revenue share; invite/approval based)
  //   'none'        -> no ads; rewarded buttons still work (free reward) so the game is never broken
  //   'mock'        -> fake ad overlays, for testing the flow locally
  adProvider: 'auto',

  // Show an interstitial at most every N game-overs and at most once per this many seconds.
  interstitialEvery: 3,
  interstitialMinGapSec: 90,

  // Optional free tip jar (e.g. https://ko-fi.com/yourname). Leave '' to hide the button.
  tipUrl: '',

  // Global daily leaderboard (Supabase free tier). Both values are public by design: the anon key
  // can only call the two functions in supabase/schema.sql. Leave '' to hide the leaderboard.
  supabaseUrl: 'https://jbengufwbvlqefhoikbk.supabase.co',
  supabaseAnonKey: 'sb_publishable_Mk7qKzXiKsiqPFbe4GBCJw_ih_FT37c',

  // Public URL used in share text. Leave '' to use the current page URL.
  shareUrl: 'https://mr-grj.github.io/past-self/',
};
