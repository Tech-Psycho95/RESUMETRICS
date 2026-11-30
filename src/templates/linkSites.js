// Names for links by where they lead, for every kind of career, not only tech. A pattern ending in "." is a site name
// with any ending (behance.net, in.linkedin.com); any other pattern is a whole host or its subdomains (x.com matches
// x.com, not dropbox.com). The first match wins, so a narrower host comes before a broader one.
// Anything not listed shows its domain, and the editor asks the person to name it (FormatPanel, StructurePanel).

export const LINK_SITES = [
  // Professional networks and social
  ['linkedin.', 'LinkedIn'], ['xing.', 'XING'], ['twitter.', 'X (Twitter)'], ['x.com', 'X (Twitter)'], ['threads.net', 'Threads'],
  ['threads.com', 'Threads'], ['bsky.app', 'Bluesky'], ['facebook.', 'Facebook'], ['fb.com', 'Facebook'], ['instagram.', 'Instagram'],
  ['reddit.', 'Reddit'], ['quora.', 'Quora'], ['about.me', 'About.me'], ['linktr.ee', 'Linktree'], ['beacons.ai', 'Beacons'],
  ['calendly.', 'Calendly'],
  // Messaging
  ['wa.me', 'WhatsApp'], ['whatsapp.', 'WhatsApp'], ['t.me', 'Telegram'], ['telegram.', 'Telegram'], ['signal.me', 'Signal'],
  ['discord.', 'Discord'],
  // Software, data and engineering
  ['github.', 'GitHub'], ['gitlab.', 'GitLab'], ['bitbucket.', 'Bitbucket'], ['stackoverflow.', 'Stack Overflow'], ['kaggle.', 'Kaggle'],
  ['huggingface.', 'Hugging Face'], ['replit.', 'Replit'], ['codepen.', 'CodePen'], ['leetcode.', 'LeetCode'], ['hackerrank.', 'HackerRank'],
  ['hackerearth.', 'HackerEarth'], ['codechef.', 'CodeChef'], ['codeforces.', 'Codeforces'], ['atcoder.', 'AtCoder'], ['topcoder.', 'Topcoder'],
  ['geeksforgeeks.', 'GeeksforGeeks'], ['exercism.', 'Exercism'], ['devpost.', 'Devpost'], ['devfolio.', 'Devfolio'], ['unstop.', 'Unstop'],
  ['public.tableau.com', 'Tableau Public'], ['observablehq.com', 'Observable'], ['npmjs.com', 'npm'], ['pypi.org', 'PyPI'],
  ['hub.docker.com', 'Docker Hub'], ['play.google.com', 'Google Play'], ['apps.apple.com', 'App Store'], ['producthunt.', 'Product Hunt'],
  ['dev.to', 'DEV'], ['hashnode.', 'Hashnode'],
  // Design, art and photography
  ['behance.', 'Behance'], ['dribbble.', 'Dribbble'], ['figma.', 'Figma'], ['canva.com', 'Canva'], ['artstation.', 'ArtStation'],
  ['deviantart.', 'DeviantArt'], ['coroflot.', 'Coroflot'], ['500px.', '500px'], ['flickr.', 'Flickr'], ['vsco.co', 'VSCO'],
  ['pinterest.', 'Pinterest'], ['houzz.', 'Houzz'], ['unsplash.', 'Unsplash'], ['etsy.', 'Etsy'],
  // Video, music, podcasts and acting
  ['youtube.', 'YouTube'], ['youtu.be', 'YouTube'], ['vimeo.', 'Vimeo'], ['tiktok.', 'TikTok'], ['twitch.', 'Twitch'],
  ['soundcloud.', 'SoundCloud'], ['spotify.', 'Spotify'], ['podcasts.apple.com', 'Apple Podcasts'], ['music.apple.com', 'Apple Music'],
  ['bandcamp.', 'Bandcamp'], ['imdb.', 'IMDb'], ['backstage.com', 'Backstage'], ['mandy.com', 'Mandy'], ['spotlight.com', 'Spotlight'],
  ['patreon.', 'Patreon'], ['ko-fi.', 'Ko-fi'], ['buymeacoffee.', 'Buy Me a Coffee'],
  // Writing, journalism and publishing
  ['medium.', 'Medium'], ['substack.', 'Substack'], ['muckrack.', 'Muck Rack'], ['clippings.me', 'Clippings.me'], ['contently.', 'Contently'],
  ['goodreads.', 'Goodreads'], ['wattpad.', 'Wattpad'], ['amazon.', 'Amazon'], ['issuu.', 'Issuu'], ['scribd.', 'Scribd'],
  ['slideshare.', 'SlideShare'], ['speakerdeck.', 'Speaker Deck'],
  // Research and academia
  ['scholar.google.', 'Google Scholar'], ['patents.google.com', 'Google Patents'], ['orcid.', 'ORCID'], ['researchgate.', 'ResearchGate'],
  ['academia.edu', 'Academia.edu'], ['ssrn.', 'SSRN'], ['arxiv.', 'arXiv'], ['pubmed.ncbi.nlm.nih.gov', 'PubMed'],
  ['semanticscholar.', 'Semantic Scholar'], ['scopus.', 'Scopus'], ['webofscience.', 'Web of Science'], ['osf.io', 'OSF'],
  ['zenodo.', 'Zenodo'], ['figshare.', 'Figshare'], ['dblp.', 'DBLP'], ['ieeexplore.ieee.org', 'IEEE Xplore'], ['dl.acm.org', 'ACM Digital Library'],
  // Courses and certificates
  ['credly.', 'Credly'], ['credential.net', 'Accredible'], ['accredible.', 'Accredible'], ['coursera.', 'Coursera'], ['edx.', 'edX'],
  ['udemy.', 'Udemy'], ['udacity.', 'Udacity'], ['datacamp.', 'DataCamp'], ['freecodecamp.', 'freeCodeCamp'], ['skillshare.', 'Skillshare'],
  ['learn.microsoft.com', 'Microsoft Learn'], ['cloudskillsboost.google', 'Google Cloud Skills Boost'], ['trailhead.salesforce.com', 'Trailhead'],
  ['nptel.ac.in', 'NPTEL'], ['swayam.gov.in', 'SWAYAM'],
  // Freelancing, jobs and companies
  ['upwork.', 'Upwork'], ['fiverr.', 'Fiverr'], ['freelancer.', 'Freelancer'], ['toptal.', 'Toptal'], ['contra.com', 'Contra'],
  ['wellfound.', 'Wellfound'], ['angel.co', 'Wellfound'], ['crunchbase.', 'Crunchbase'], ['indeed.', 'Indeed'], ['naukri.', 'Naukri'],
  ['glassdoor.', 'Glassdoor'], ['internshala.', 'Internshala'], ['peerlist.', 'Peerlist'], ['topmate.', 'Topmate'],
  // Healthcare and law
  ['doximity.', 'Doximity'], ['healthgrades.', 'Healthgrades'], ['practo.', 'Practo'], ['avvo.', 'Avvo'],
  // Files and documents
  ['drive.google.com', 'Google Drive'], ['docs.google.com', 'Google Docs'], ['dropbox.', 'Dropbox'], ['onedrive.live.com', 'OneDrive'],
  ['1drv.ms', 'OneDrive'], ['notion.so', 'Notion']
]

// Places people build their own pages: the host says where it is built, not what it is ("Portfolio", "Blog", a
// studio's name), so these are never named for the site; the person names them.
export const PERSONAL_HOSTS = [
  'github.io', 'gitlab.io', 'vercel.app', 'netlify.app', 'pages.dev', 'web.app', 'firebaseapp.com', 'onrender.com', 'herokuapp.com',
  'myportfolio.com', 'wixsite.com', 'squarespace.com', 'carrd.co', 'webflow.io', 'wordpress.com', 'blogspot.com', 'notion.site',
  'format.com', 'cargo.site', 'canva.site', 'framer.website', 'framer.ai', 'super.site', 'weebly.com', 'mystrikingly.com',
  'godaddysites.com', 'journoportfolio.com', 'sites.google.com'
]

const onHost = (host, suffix) => host === suffix || host.endsWith(`.${suffix}`)
const siteMatches = (host, pattern) => pattern.endsWith('.')
  ? host.startsWith(pattern) || host.includes(`.${pattern}`)
  : onHost(host, pattern)

/** The site's name for a host ("behance.net" → "Behance"), or '' when the host does not say what the link is. */
export function siteNameFor(host) {
  const clean = String(host ?? '').toLowerCase()
  if (!clean || PERSONAL_HOSTS.some(suffix => onHost(clean, suffix))) return ''
  return LINK_SITES.find(([pattern]) => siteMatches(clean, pattern))?.[1] ?? ''
}
