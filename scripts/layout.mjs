const brand =
  '<a href="/" class="brand"><img src="/preview-assets/brand-mark.png" alt=""><span>The AffluentAccelerators<small>People | Business | Impact</small></span></a>';
const whatsapp = "https://whatsapp.com/channel/0029VbF4VgZAojYzawgu8I0Q";
const nav = [
  ["/#about", "About"],
  ["/consulting", "Consulting"],
  ["/events", "Events"],
  ["/careers", "Careers"],
  ["/product", "Shop"],
  ["/forms", "Forms"],
  ["/#insights", "Insights"],
];
const extra = [
  ["/program", "Programmes"],
  ["/contact", "Contact"],
  [whatsapp, "WhatsApp channel ↗"],
];
const links = (items) =>
  items
    .map(([url, label]) => '<a href="' + url + '">' + label + "</a>")
    .join("");
const call = '<a class="btn y" href="/booking">Book a call ↗</a>';
const header = `<header class="dark"><div class="wrap apart">${brand}<nav aria-label="Main">${links(nav)}${call}</nav><details class="mobile"><summary aria-label="Menu"><svg width="26" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 6h20M2 12h20M2 18h20"/></svg></summary><div class="fly">${links([...nav, ...extra])}${call}</div></details></div></header>`;
const footer = `<footer class="dark firm-foot"><div class="wrap"><div class="firm-grid">
<div>${brand}<p>Business consulting, acceleration and professional development.</p></div>
<div><h4>Consulting</h4>${links([
  ["/#services", "Our practices"],
  ["/#approach", "How we work"],
  ["/#experience", "Case studies"],
  ["/survey?slug=free-business-audit", "Free business audit"],
])}</div>
<div><h4>Programmes</h4>${links([
  ["/careers#pathway", "Career pathway"],
  ["/program", "Trainee tracks"],
  ["/events", "Events & webinars"],
  ["/forms", "Forms & applications"],
])}</div>
<div><h4>Talk to us</h4>${links([
  ["tel:+2349039545275", "+234 903 954 5275"],
  [
    "mailto:advisory@affluentaccelerators.com",
    "advisory@affluentaccelerators.com",
  ],
  [whatsapp, "WhatsApp channel ↗"],
  ["/contact", "Contact us"],
])}</div></div>
<div class="firm-base">The AffluentAccelerators <a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="#top">Back to top ↑</a></div></div></footer>`;
export function layout(html) {
  return html
    .replace('<body class="site">', '<body class="site" id="top">')
    .replace(
      "</head>",
      '<link rel="stylesheet" href="/preview-assets/firm.css"></head>',
    )
    .replace(/<header[^>]*>[\s\S]*?<\/header>/, header)
    .replace(/<footer[^>]*>[\s\S]*?<\/footer>/, footer);
}
