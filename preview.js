/* Public read-only / isolated preview UI. No external scripts, no payment, no Apps Script. */
(() => {
  "use strict";
  const cfg = window.AFFLUENT_PREVIEW || {
    apiBase: "/api/v1/public",
    mode: "isolated-preview",
  };
  const base = cfg.apiBase;
  document
    .querySelectorAll(".fly a")
    .forEach((a) =>
      a.addEventListener("click", () => (a.closest("details").open = false)),
    );
  const tracks = {
    "business-development": [
      "1794409532-762538d8",
      "Business Development Manager",
      "Research prospects, practise discovery calls and build a pipeline from first contact to proposal.",
      "A prospect list, outreach sequence and weekly sales review.",
    ],
    "executive-assistant": [
      "1794380163-c794c2d7",
      "Executive Assistant",
      "Manage a founder\u2019s calendar, prepare briefs, document decisions and keep commitments visible.",
      "A weekly briefing pack, decision log and follow-up tracker.",
    ],
    "social-media": [
      "1794409532-3fda3e86",
      "Social Media Manager",
      "Define an audience, turn a campaign goal into a content calendar and evaluate the response.",
      "A campaign brief, publishing calendar and performance report.",
    ],
  };
  const page = (location.pathname.split("/").pop() || "index").replace(
    /\.html$/,
    "",
  );
  const params = new URLSearchParams(location.search);
  const legacyFormAliases={"business-audit":"free-business-audit","consulting-inquiry":"free-business-audit","audit-inquiry":"free-business-audit","business-audit-inquiry":"free-business-audit","analyst-application":"career-application","internship-application":"internship-application"};
  const askedSlug=params.get("slug")||(["forms","survey","application","interest"].includes(page)?legacyFormAliases[location.hash.slice(1)]:null);
  const slug=askedSlug==="analyst-application"?"career-application":askedSlug;
  const el = (name, attrs = {}, children = []) => {
    const n = document.createElement(name);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null) continue;
      if (k === "text") n.textContent = String(v);
      else if (k === "class") n.className = v;
      else if (k === "disabled") n.disabled = !!v;
      else n.setAttribute(k, String(v));
    }
    for (const c of [].concat(children))
      n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return n;
  };
  const a = (label, path, cls = "btn") =>
    el("a", { href: path, class: cls, text: label });
  const text = (s) => el("p", { text: s });
  const heading = (s, l = 2) => el("h" + l, { text: s });
  const status = el("div", {
    class: "preview-service",
    role: "status",
    text: "Checking isolated preview service…",
  });

  let ready = false;
  const route = (name, s) =>
    "/" + name + (s ? "?slug=" + encodeURIComponent(s) : "");
  const url = (path) => {
    if (base !== "/api/v1/public")
      throw Error("Preview API must be same origin.");
    return base + path;
  };
  async function req(path, opts = {}) {
    if (opts.method && opts.method !== "GET" && !ready)
      throw Error(
        "The isolated preview service has not been verified. No submission was attempted.",
      );
    const r = await fetch(url(path), {
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      ...opts,
      headers: {
        Accept: "application/json",
        ...(opts.method === "POST"
          ? { "Content-Type": "application/json" }
          : {}),
        ...(opts.headers || {}),
      },
    });
    if (!r.ok)
      throw Error(
        r.status === 400
          ? (await r.json()).error
          : r.status === 409
            ? "This item or slot has changed. Refresh before trying again."
            : r.status === 404
              ? "This item is not available."
              : r.status === 429
                ? "Too many requests; please wait before trying again."
                : "The preview service could not complete the request.",
      );
    const data = await r.json();
    if (!data || typeof data !== "object")
      throw Error("The service response could not be verified.");
    return data;
  }
  const list = async (name, query = "") => {
    const d = await req("/" + name + query);
    if (!Array.isArray(d.items)) throw Error("Invalid catalogue response.");
    return d.items;
  };
  const detail = async (name, id) => {
    if (!/^[a-z0-9-]{1,120}$/.test(id || ""))
      throw Error("This item is not available.");
    const d = await req("/" + name + "/" + encodeURIComponent(id));
    if (!d.item || d.item.slug !== id)
      throw Error("This item is not available.");
    return d.item;
  };
  const card = (title, desc, link, label, tag) =>
    el("article", { class: "card" }, [
      tag ? el("span", { class: "badge", text: tag }) : "",
      heading(title, 3),
      text(desc || ""),
      link ? a(label, link, "textlink") : "",
    ]);
  const safeTitle = (item) =>
    typeof item.title === "string" ? item.title : "Published item";
  const date = (s, zone = "Africa/Lagos") => {
    const d = new Date(s);
    try {
      return Number.isNaN(d.getTime())
        ? "Time to be confirmed"
        : new Intl.DateTimeFormat("en-NG", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: zone,
          }).format(d) +
            " · " +
            zone;
    } catch {
      return "Time to be confirmed";
    }
  };
  const money = (item) => {
    const n = item.price_minor ?? item.amount_minor ?? item.price_kobo;
    const cur = item.currency;
    if (Number.isInteger(n) && n >= 0 && /^[A-Z]{3}$/.test(cur || "")) {
      try {
        return new Intl.NumberFormat("en-NG", {
          style: "currency",
          currency: cur,
        }).format(n / 100);
      } catch {}
    }
    return "Price to be confirmed";
  };
  const field = (label, type, name, required = false, options = []) => {
    const inp =
      type === "select"
        ? el("select", { name, required: required ? "" : null }, [
            el("option", { value: "", text: "Choose an option" }),
            ...options.map((o) =>
              typeof o === "object"
                ? el("option", { value: o.value, text: o.label ?? o.value })
                : el("option", { value: o, text: o }),
            ),
          ])
        : type === "textarea"
          ? el("textarea", {
              name,
              required: required ? "" : null,
              maxlength: 2000,
            })
          : el("input", {
              name,
              type,
              required: required ? "" : null,
              maxlength: 240,
            });
    return el("label", {}, [label + (required ? " *" : ""), inp]);
  };
  const consent = (name, label, required = false) =>
    el("label", { class: "consent-check" }, [
      el("input", { type: "checkbox", name, required: required ? "" : null }),
      label,
    ]);
  const contactFields = () =>
    el("div", { class: "fields" }, [
      field("Full name", "text", "contact_name", true),
      field("Email address", "email", "contact_email", true),
      field("Business name", "text", "company"),
      field("Phone · optional", "tel", "contact_phone"),
    ]);
  const contact = (form) => {
    const name = form.elements.contact_name.value.trim(),
      email = form.elements.contact_email.value.trim(),
      phone = form.elements.contact_phone.value.trim() || undefined;
    if (
      !name ||
      !/@example\.(com|test)$/i.test(email) ||
      (phone && !/^\+120255501[0-9]{2}$/.test(phone))
    )
      throw Error(
        "Use fictional preview details: example.com or example.test email and optional +1 202 555 0100–0199 phone (no spaces).",
      );
    return { name, email, phone, company: form.elements.company.value.trim() };
  };
  const uuid = () =>
    crypto.randomUUID
      ? crypto.randomUUID()
      : [...crypto.getRandomValues(new Uint8Array(16))]
          .map((n) => n.toString(16).padStart(2, "0"))
          .join("");
  const art = {
    book: '<div class="bookcase"><div class="book col ripple"><div class="k">The AffluentAccelerators</div><h2>The<br><span class="gold">CEOs</span><br>Playbook</h2><small>COMPILED BY<br>FULFILMENT TAIWO</small></div></div>',
    poster:
      '<div class="poster dark col"><div class="k">The AffluentAccelerators</div><h2>The Capital<br><em>Conversations</em></h2><div class="row"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 6V12L16 15"/></svg>Live online &nbsp; / &nbsp; 90 minutes</div></div>',
    go: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M5 12H19M13 6L19 12L13 18"/></svg>',
  };

  const main = document.querySelector("main");
  const div = (cls, ...nodes) => el("div", { class: cls }, nodes);
  const col = (...items) => div("col", ...items),
    kicker = (t) => div("k", t),
    tag = (t) => div("tag", t),
    sub = (t) => div("sub", t);
  const H = (s) => heading(s, 1),
    B = (s) => el("b", { text: s });
  const screen = (...items) =>
    main.replaceChildren(div("wrap section col", ...items));
  const split = (l, r) => screen(div("split start", l, r));
  const link = (name, s, label = "View details") =>
    a(label + " →", route(name, s), "btn");
  const pane = (...nodes) => div("card col", ...nodes);
  const intro = (k, t, s) => div("col intro", kicker(k), H(t), text(s));
  function graphic(it, fallback) {
    if (it.hero_image && /^(https:\/\/|\/(?![\\/]))/i.test(it.hero_image))
      return el("img", {
        src: it.hero_image,
        alt: it.title,
        class: "item-photo",
        referrerpolicy: "no-referrer",
      });
    if (fallback === "book" && !/playbook/i.test(it.title))
      return div(
        "poster col dark",
        kicker("The AffluentAccelerators"),
        heading(it.title, 2),
        sub(it.kind),
      );
    if (
      fallback === "poster" &&
      !/capital conversations/i.test(it.category || it.title)
    )
      return div(
        "poster col dark",
        kicker("Upcoming event"),
        heading(it.title, 2),
        it.venue || "Online",
      );
    const box = div("");
    box.innerHTML = art[fallback];
    return box.firstElementChild;
  }
  function submit(form, endpoint, version, extra, expected, label) {
    const button = el("button", { class: "btn", type: "submit", text: label }),
      msg = el("div", { class: "answer", role: "status" });
    form.append(
      consent(
        "request_consent",
        "I agree to submit these fictional details for this request.",
        true,
      ),
      consent("marketing", "I would also like business updates. Optional."),
      button,
      msg,
    );
    let prev = "",
      key = "",
      busy = false;
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (busy || !form.reportValidity()) return;
      try {
        const data = {
          version,
          contact: contact(form),
          consent: { marketing: form.elements.marketing.checked },
          ...extra(form),
        };
        const json = JSON.stringify(data);
        if (json !== prev) {
          prev = json;
          key = uuid();
        }
        busy = true;
        button.disabled = true;
        msg.textContent = "Saving…";
        const r = await req(endpoint, {
          method: "POST",
          body: JSON.stringify({ ...data, idempotency_key: key }),
        });
        if (!r.reference || r.status !== expected)
          throw Error(
            "We could not confirm this request. Retry with the same details.",
          );
        const title = {
          requested: "Your time is on hold.",
          received: "Thank you, " + data.contact.name + ".",
          registered: "Your seat is reserved.",
          pending_test: "Your test order is pending.",
        }[expected];
        const note = {
          requested:
            "The owner has 30 minutes to confirm this request. After the hold expires, the time can reopen.",
          received: "Your response is saved for review.",
          registered: "Your registration is saved for this session.",
          pending_test:
            "No money was taken. Only the owner can simulate payment. Check the result below.",
        }[expected];
        const result = pane(
          tag("Preview only"),
          heading(title),
          text(note),
          B(r.reference),
          sub("No messages were sent. This is a test record."),
          a("Back to home", "/", "link"),
        );
        if (expected === "pending_test") {
          const update = el("button", {
              type: "button",
              class: "btn",
              text: "Check payment status",
            }),
            summary = col(B(money(r)), update);
          result.append(summary);
          update.onclick = async () => {
            update.disabled = true;
            try {
              const { item: o } = await req("/order-status", {
                method: "POST",
                body: JSON.stringify({
                  idempotency_key: key,
                  reference: r.reference,
                }),
              });
              if (o.reference !== r.reference)
                throw Error("Reference mismatch.");
              const paid = o.status === "paid_test";
              result.children[1].textContent = paid
                ? "Test receipt"
                : o.status.replaceAll("_", " ");
              result.children[2].textContent = paid
                ? "Payment verified in simulation only."
                : o.status === "pending_test"
                  ? "Awaiting owner simulation. No payment has been taken."
                  : "No further action required.";
              summary.replaceChildren(
                B(o.title + " × " + o.quantity),
                heading(money(o), 3),
                sub(o.stage || "Test checkout"),
                update,
              );
              if (paid) {
                const print = el("button", {
                  class: "btn o",
                  text: "Print receipt",
                });
                print.onclick = () => window.print();
                summary.append(print);
              }
            } catch (e) {
              update.textContent = "Retry status check";
            } finally {
              update.disabled = false;
            }
          };
        }
        form.replaceWith(result);
        result.scrollIntoView({ block: "center" });
      } catch (e) {
        msg.textContent =
          e instanceof TypeError
            ? "We could not confirm your request. Check your connection and try again with the same details."
            : e.message;
        button.disabled = false;
        button.textContent = "Try again";
        busy = false;
      }
    };
  }
  function questions(form, specs = []) {
    for (const f of specs) {
      const n = "answer_" + f.id;
      form.append(
        f.type === "checkbox"
          ? consent(n, f.label, f.required)
          : field(
              f.label,
              f.type === "phone" ? "tel" : f.type,
              n,
              f.required,
              f.options,
            ),
      );
    }
    return () =>
      Object.fromEntries(
        specs.map((f) => {
          const i = form.elements.namedItem("answer_" + f.id);
          return [
            f.id,
            i.type === "checkbox"
              ? i.checked
              : i.type === "number" && i.value !== ""
                ? Number(i.value)
                : i.value,
          ];
        }),
      );
  }
  function formBox(t) {
    const form = el("form", { class: "card fields" }, [
      heading(t, 3),
      sub(
        "Use a fictional name and email such as ada@example.test. Leave phone blank or use +12025550101.",
      ),
      contactFields(),
    ]);
    form.elements.contact_email.placeholder = "ada@example.test";
    return form;
  }

  function intakeSelector(active) {
    return div("intake-selection", heading("Apply, Inquire, or Get Started",3),
      ...[
        ["free-business-audit","Get a Free Business Audit"],
        ["career-application","Analyst Application"],
        ["internship-application","Internship Application"],
      ].map(([slug,title])=>a(title,route("survey",slug),active===slug?"active":"")),
      a("Careers & Pathway →","/careers",""),a("Join WhatsApp Channel ↗","https://whatsapp.com/channel/0029VbF4VgZAojYzawgu8I0Q",""));
  }
  const sourceOptions=["strategy-advisory","analysis-research","business-development","operations-systems","acceleration"];
  const uploadNonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
  async function uploadPart(file,start,end){
    const data=new Uint8Array(await file.slice(start,end).arrayBuffer());
    let binary="";
    for(let k=0;k<data.length;k+=32768)binary+=String.fromCharCode(...data.subarray(k,k+32768));
    return btoa(binary);
  }
  function sourceIntake(it) {
    const specs0=it.fields||[];
    const specs=specs0.some(f=>f.contact_key)?specs0:[
      {id:"contact-name",label:"Full name",type:"text",required:true,contact_key:"name"},
      {id:"contact-email",label:"Email address",type:"email",required:true,contact_key:"email"},
      {id:"contact-company",label:"Business name",type:"text",required:false,contact_key:"company"},
      {id:"contact-phone",label:"Phone",type:"phone",required:false,contact_key:"phone"},...specs0];
    const fileSpec=specs.find(f=>f.type==="file");
    const isAudit=it.source_form==="free-business-audit";
    const form=el("form",{class:"card fields",novalidate:""});
    let step=0, busy=false,prior="",requestKey="",uploadToken="",uploadDone=false,fileRevision=0;
    const progress=el("p",{class:"intake-progress","aria-live":"polite"});
    const inputs=new Map();
    const groups=isAudit?[specs.slice(0,4),specs.slice(4,9),specs.slice(9)]:[specs.slice(0,4),specs.slice(4,8),specs.slice(8)].filter(x=>x.length);
    const titles=isAudit?["Personal & contact details","Business information","Business diagnosis"]:["Personal & contact details","Background","Application details"];
    const panels=groups.map((group,i)=>{
      const panel=div("intake-step",heading(titles[i],3));
      for(const f of group){
        const label=f.label+(f.required?" *":"");
        let input;
        if(f.type==="file"){
          input=el("input",{type:"file",accept:".pdf,application/pdf","aria-label":f.label});
          input.addEventListener("change",()=>{fileRevision++;});
          const box=div("intake-file",el("label",{},[f.label,input]),sub("PDF documents only • Max 10MB • fictional preview files only"));panel.append(box);
        }else{
          const attrs={name:f.id,required:f.required?"":null,placeholder:f.placeholder||null,"aria-label":f.label};
          input=f.type==="select"?el("select",attrs,[el("option",{value:"",text:"Select "+f.label,disabled:true}),...f.options.map((v,j)=>el("option",{value:v,text:f.option_labels?.[j]||v}))]):f.type==="textarea"?el("textarea",{...attrs,maxlength:6000}):el("input",{...attrs,type:f.type==="phone"?"tel":f.type,maxlength:500});
          if(f.default_option)input.value=f.default_option;
          else if(f.type==="select")input.value="";
          panel.append(el("label",{},[label,input]));
        }
        inputs.set(f.id,input);
      }
      return panel;
    });
    const back=el("button",{type:"button",class:"btn o",text:"Back"});
    const next=el("button",{type:"button",class:"btn",text:"Continue →"});
    const controls=div("intake-controls",back,next);
    const button=el("button",{class:"btn",type:"submit",text:isAudit?"Submit & Get My Free Business Audit":"Submit application"});
    const message=el("div",{class:"answer",role:"status"});
    const final=div("intake-final",consent("request_consent","I agree to submit these fictional details for this request.",true),consent("marketing","I would also like business updates. Optional."),button);
    form.append(progress,...panels,controls,final,message);
    function show(i){step=i;panels.forEach((p,j)=>p.hidden=j!==step);back.hidden=step===0;next.hidden=step===panels.length-1;final.hidden=step!==panels.length-1;progress.textContent="Step "+(step+1)+" of "+panels.length;message.textContent="";}
    // Explicitly validate the active step; hidden inputs cannot receive validation focus.
    function valid(i){const group=groups[i];for(const f of group){const el=inputs.get(f.id);if(f.type!=="file"&&!el.checkValidity()){show(i);el.reportValidity();return false;}}return true;}
    back.onclick=()=>{if(!busy){show(step-1);progress.scrollIntoView({block:"start"});}};
    next.onclick=()=>{if(!busy&&valid(step)){show(step+1);progress.scrollIntoView({block:"start"});}};
    form.onsubmit=async e=>{
      e.preventDefault();if(busy)return;
      for(let i=0;i<panels.length;i++)if(!valid(i))return;
      if(!final.querySelector("[name=request_consent]").checked){show(panels.length-1);final.querySelector("[name=request_consent]").reportValidity();return;}
      busy=true;button.disabled=true;
      const lock=()=>Array.from(form.querySelectorAll("input,select,textarea,button")).forEach(n=>n.disabled=true);
      const unlock=()=>Array.from(form.querySelectorAll("input,select,textarea,button")).forEach(n=>n.disabled=false);
      lock();
      try{
        const contact={},answers={};
        for(const f of specs){if(f.type==="file")continue;const node=inputs.get(f.id);let v=node.value.trim();if(f.type==="number"&&v!=="")v=Number(v);if(f.type==="checkbox")v=node.checked;if(f.contact_key)contact[f.contact_key]=v;else answers[f.id]=v;}
        if(!/@(?:example\.(?:com|org|net|test)|[^@.]+\.example\.test)$/i.test(contact.email)||!contact.name||
           (contact.phone&&!/^\+120255501[0-9]{2}$/.test(contact.phone.replace(/[ ()-]/g,""))))
          throw Error("Use fictional preview details only: example.test email and a reserved fictional phone (+12025550101).");
        const file=fileSpec?inputs.get(fileSpec.id).files?.[0]:null;
        if(file&&(file.size<1||file.size>10485760||!file.name.toLowerCase().endsWith(".pdf")||(file.type&&file.type!=="application/pdf")))throw Error("Choose one PDF no larger than 10 MB.");
        if(fileSpec?.alternative_field&&!file&&!answers[fileSpec.alternative_field])throw Error("Provide a PDF CV or portfolio link.");
        const service=params.get("service");
        const data={version:it.version,contact,answers,consent:{marketing:final.querySelector("[name=marketing]").checked},...(sourceOptions.includes(service)?{service_source:service}:{})};
        const fingerprint=JSON.stringify([data,file?{name:file.name,size:file.size,modified:file.lastModified,revision:fileRevision}:null]);
        if(prior!==fingerprint){prior=fingerprint;requestKey=uuid();uploadToken=uploadNonce();uploadDone=false;}
        const endpoint="/forms/"+encodeURIComponent(it.slug);
        if(file&&!uploadDone){
          message.textContent="Preparing private PDF upload…";
          const begin=await req(endpoint+"/upload",{method:"POST",body:JSON.stringify({version:it.version,idempotency_key:requestKey,field_id:fileSpec.id,upload_token:uploadToken,name:file.name,size_bytes:file.size,mime:"application/pdf"})});
          if(!begin.id||begin.chunk_bytes!==1048576)throw Error("Unable to confirm upload setup.");
          const count=Math.ceil(file.size/begin.chunk_bytes);
          for(let i=0;i<count;i++){
            message.textContent="Uploading private PDF ("+(i+1)+" / "+count+")…";
            const data=await uploadPart(file,i*begin.chunk_bytes,(i+1)*begin.chunk_bytes);
            const part=await req(endpoint+"/upload-chunk",{method:"POST",body:JSON.stringify({id:begin.id,upload_token:uploadToken,index:i,data})});
            if(part.index!==i)throw Error("Upload part not confirmed.");
          }
          uploadDone=true;
        }
        message.textContent="Saving your test response…";
        const result=await req(endpoint+"/submissions",{method:"POST",body:JSON.stringify({...data,idempotency_key:requestKey,...(file?{upload_token:uploadToken}:{})})});
        if(result.status!=="received"||!result.reference)throw Error("Response not confirmed. Retry with the same details.");
        const saved=pane(tag("Preview only"),heading("Thank you, "+contact.name+"."),text("Your response is saved for owner review."),B(result.reference),sub("No messages were sent. This is a test record."),a("Back to home","/","link"));
        form.replaceWith(saved);saved.scrollIntoView({block:"center"});
      }catch(err){message.textContent=err.message||"Unable to confirm submission. Retry with the same details.";unlock();busy=false;}
    };
    show(0);
    screen(div("intake-form-shell",intakeSelector(it.slug),intro(it.source_form==="free-business-audit"?"Free Business Audit":"Applications",it.title,it.description||"Use fictional preview details only. No messages or payment will be sent."),form));
  }
  function formPage(it) {
    if(it.fields?.some(f=>f.contact_key||f.type==="file"))return sourceIntake(it);
    const form = formBox("Your details"),
      answers = questions(form, it.fields);
    const select = form.querySelector(
      "select[name=answer_service],select[name=answer_path],select[name=answer_track]",
    );
    const option = params.get("option");
    if (
      select &&
      option !== null &&
      /^\d$/.test(option) &&
      Number(option) + 1 < select.options.length
    )
      select.selectedIndex = Number(option) + 1;
    submit(
      form,
      "/forms/" + it.slug + "/submissions",
      it.version,
      () => ({ answers: answers() }),
      "received",
      it.slug === "free-business-audit"
        ? "Request my free audit"
        : it.slug === "career-application"
          ? "Submit application"
          : it.slug === "advisory-enquiry"
            ? "Send enquiry"
            : "Submit answers",
    );
    split(
      intro(
        it.slug === "free-business-audit"
          ? "Free business audit"
          : "The AffluentAccelerators",
        it.title,
        it.description,
      ),
      form,
    );
  }
  function eventPage(it) {
    const info = col(
        graphic(it, "poster"),
        heading(it.title, 2),
        text(it.description),
        B(it.venue),
      ),
      dates = col(heading("Choose a session", 2));
    const paneRoot = div("col", dates);
    for (const o of it.occurrences || []) {
      const open = o.registration_open && Date.parse(o.start_at) > Date.now(),
        d = new Date(o.start_at);
      const dt = new Intl.DateTimeFormat("en-GB", {
        timeZone: it.timezone,
        day: "numeric",
        month: "short",
      })
        .format(d)
        .split(" ");
      const choose = el("button", {
        class: "btn",
        text: open ? "Register" : "Closed",
        disabled: !open,
      });
      const label = date(o.start_at, it.timezone);
      dates.append(
        div(
          "item",
          div("date", dt[0], el("span", { text: dt[1] })),
          div(
            "flex col tight",
            B(label),
            sub(
              o.capacity_remaining == null
                ? "Free entry"
                : o.capacity_remaining + " seats left",
            ),
          ),
          choose,
        ),
      );
      choose.onclick = () => {
        const form = formBox("Reserve your seat"),
          change = el("button", {
            type: "button",
            class: "link",
            text: "Change session",
          });
        change.onclick = () => paneRoot.replaceChildren(dates);
        form.prepend(B(label), change);
        const answers = questions(form, it.registration_fields);
        submit(
          form,
          "/events/" + it.slug + "/register",
          it.version,
          () => ({ occurrence_id: o.id, answers: answers() }),
          "registered",
          "Reserve my seat",
        );
        paneRoot.replaceChildren(form);
        form.scrollIntoView({ block: "start" });
      };
    }
    split(info, paneRoot);
    if (it.slug === "capital-conversations") {
      const topics = div(
        "wrap section col",
        kicker("Inside the conversation"),
        heading("What makes a business investable?"),
        div(
          "trio",
          pane(
            heading("Founder dependency", 3),
            text(
              "Which decisions stop when you step away? Learn to document those decisions and hand them over.",
            ),
          ),
          pane(
            heading("Margins and cash flow", 3),
            text(
              "Trace one order from sale to payment. Check what remains after direct costs and how long collection takes.",
            ),
          ),
          pane(
            heading("Questions for the host", 3),
            text(
              "Bring one decision you need to make. Add your question when you choose a session.",
            ),
          ),
        ),
      );
      topics.append(
        heading("Before you register"),
        sub("An online conversation hosted by Fulfilment Taiwo."),
      );
      for (const [q, answer] of [
        [
          "Is there a fee?",
          "The preview session is free. Choose a date and register once for that session.",
        ],
        [
          "Where will we meet?",
          "The event is planned for Google Meet. This test website records a sample registration only. It does not send meeting invitations.",
        ],
        [
          "Is a replay guaranteed?",
          "No replay has been announced. Plan to attend the live session.",
        ],
        [
          "How will my information be used?",
          "The team can view your question with your registration. Marketing consent is optional. Use fictional data during this preview.",
        ],
      ])
        topics.append(
          el("details", { class: "unfold" }, [
            el("summary", { text: q }),
            col(text(answer)),
          ]),
        );
      main.append(topics);
    }
  }
  function product(it) {
    const artBox = graphic(it, "book");
    const info = col(
      kicker(it.kind + " edition"),
      H(it.title),
      heading(money(it), 3),
      text(it.description),
    );
    const open = it.available && it.checkout_mode === "test_only";
    if (!open || page !== "checkout") {
      info.append(
        open
          ? link("checkout", it.slug, "Continue to checkout")
          : tag("Currently unavailable"),
        sub("Preview price only. No real payment or delivery."),
      );
      return screen(div("pair center", artBox, info));
    }
    const form = formBox("Checkout"),
      physical = it.kind === "physical",
      summary = pane(
        heading("Order summary", 3),
        B(it.title),
        sub("Test only · No money will be taken."),
      );
    form.append(
      field(
        "Quantity",
        "select",
        "quantity",
        true,
        Array.from(
          { length: Math.min(50, it.remaining_quantity ?? 50) },
          (_, i) => i + 1,
        ),
      ),
    );
    form.elements.quantity.value = "1";
    if (physical) {
      form.append(
        field("Delivery option", "select", "method", true, [
          { label: "Pickup", value: "pickup" },
          { label: "Delivery within Nigeria", value: "delivery" },
        ]),
        field("Fictional delivery address", "textarea", "address"),
      );
      form.elements.method.value = "pickup";
    }
    function calculate() {
      const delivery = physical && form.elements.method.value === "delivery";
      if (physical) {
        form.elements.address.required = delivery;
        form.elements.address.parentElement.hidden = !delivery;
        form.elements.address.disabled = !delivery;
      }
      const cost = Number(form.elements.quantity.value) * it.price_minor,
        fee = delivery ? it.delivery_minor || 0 : 0;
      summary.replaceChildren(
        kicker("Order summary"),
        heading(it.title, 3),
        text("Subtotal · " + money({ currency: "NGN", amount_minor: cost })),
        text("Delivery · " + money({ currency: "NGN", amount_minor: fee })),
        div("rule"),
        heading(
          "Total " + money({ currency: "NGN", amount_minor: cost + fee }),
        ),
        sub("Test order only. No card details, real payment or shipping."),
      );
    }
    form.onchange = calculate;
    calculate();
    submit(
      form,
      "/products/" + it.slug + "/orders",
      it.version,
      (f) => ({
        quantity: Number(f.elements.quantity.value),
        delivery: physical
          ? {
              method: f.elements.method.value,
              address:
                f.elements.method.value === "delivery"
                  ? f.elements.address.value
                  : "",
            }
          : undefined,
      }),
      "pending_test",
      "Create test order",
    );
    split(summary, form);
  }
  function booking(it) {
    const form = formBox("Request a time"),
      slots = div("slots"),
      msg = sub("Choose a date to see available times."),
      choose = field("Date · " + it.timezone, "date", "date", true),
      input = choose.querySelector("input");
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: it.timezone,
    }).format(new Date());
    input.min = today;
    const cal = col(),
      cursor = new Date(today.slice(0, 7) + "-01T12:00Z");
    function paint() {
      const nav = div("apart"),
        days = div("days", ...["M", "T", "W", "T", "F", "S", "S"].map(B));
      for (const delta of [-1, 1]) {
        const bt = el("button", {
          type: "button",
          class: "btn o",
          text: delta === 1 ? "›" : "‹",
          "aria-label": delta === 1 ? "Next month" : "Previous month",
          disabled:
            delta < 0 && cursor.toISOString().slice(0, 7) <= today.slice(0, 7),
        });
        bt.onclick = () => {
          cursor.setUTCMonth(cursor.getUTCMonth() + delta);
          paint();
        };
        nav.append(bt);
        if (delta < 0)
          nav.append(
            heading(
              cursor.toLocaleDateString("en-GB", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }),
              3,
            ),
          );
      }
      for (let i = 0; i < (cursor.getUTCDay() + 6) % 7; i++)
        days.append(div(""));
      const day = new Date(cursor);
      while (day.getUTCMonth() === cursor.getUTCMonth()) {
        const val = day.toISOString().slice(0, 10),
          bt = el("button", {
            type: "button",
            text: day.getUTCDate(),
            class: val === input.value ? "selected" : "",
            disabled: val < today,
          });
        bt.onclick = () => {
          input.value = val;
          input.dispatchEvent(new Event("change"));
        };
        days.append(bt);
        day.setUTCDate(day.getUTCDate() + 1);
      }
      cal.replaceChildren(nav, days);
    }
    paint();
    form.prepend(cal, choose, msg, slots);
    form.append(field("What would you like to discuss?", "textarea", "note"));
    let chosen = "",
      gen = 0;
    input.onchange = async () => {
      const id = ++gen;
      chosen = "";
      slots.replaceChildren();
      msg.textContent = "Checking availability…";
      if (input.value) {
        cursor.setTime(Date.parse(input.value.slice(0, 7) + "-01T12:00Z"));
        paint();
      }
      try {
        const times = await list(
          "booking-types/" + it.slug + "/slots",
          "?date=" + encodeURIComponent(input.value),
        );
        if (id !== gen) return;
        msg.textContent = times.length
          ? "Choose an available time"
          : "No openings on this day. Choose another date.";
        for (const o of times) {
          const bt = el("button", {
            class: "slot",
            type: "button",
            text: new Intl.DateTimeFormat("en-NG", {
              hour: "numeric",
              minute: "2-digit",
              timeZone: it.timezone,
            }).format(new Date(o.start_at)),
          });
          bt.onclick = () => {
            chosen = o.start_at;
            slots
              .querySelectorAll("button")
              .forEach((x) => x.classList.remove("selected"));
            bt.classList.add("selected");
          };
          slots.append(bt);
        }
      } catch (e) {
        if (id === gen) msg.textContent = e.message;
      }
    };
    submit(
      form,
      "/booking-types/" + it.slug + "/book",
      it.version,
      () => {
        if (!chosen) throw Error("Choose an available time.");
        return { start_at: chosen, note: form.elements.note.value };
      },
      "requested",
      "Request this time",
    );
    split(
      col(
        intro("Consultation", it.title, it.description),
        B(it.duration_minutes + " minutes · " + it.timezone),
        sub("Your request is held for 30 minutes while the owner reviews it."),
      ),
      form,
    );
  }

  const activeItems = (xs) =>
    xs.some((x) => !x.slug.startsWith("demo-"))
      ? xs.filter((x) => !x.slug.startsWith("demo-"))
      : xs;
  async function home() {
    const [content, events, products, forms] = await Promise.all(
      ["content", "events", "products", "forms"].map((t) => list(t)),
    );
    const doc = content.find((x) => x.slug === "home");
    const hero = main.querySelector(".hero");
    if (doc) {
      const title = hero.querySelector("h1");
      if (doc.title !== "Build a business that can grow beyond you." && doc.title !== "We Accelerate Businesses. We Develop People. We Build Growth Systems.") {
        title.classList.add("alt");
        title.textContent = doc.title;
      }
      if (doc.description && doc.description !== "We help you win clients, give your team clear responsibilities and put the way you work into a playbook others can follow.")
        hero.querySelector("p").textContent = doc.description;
      const primary = hero.querySelector(".audit");
      if (doc.button) primary.replaceChildren(doc.button + " →");
      if (doc.form_slug) primary.href = route("survey", doc.form_slug);
      if (doc.hero_image && /^(https:\/\/|\/(?![\\/]))/.test(doc.hero_image) && !doc.hero_image.includes("cohort.jpg"))
        hero.querySelector("img").src = doc.hero_image;
    }
    const target = document.getElementById("features");
    const featured = (items, id) =>
      items.find((x) => x.slug === id) || activeItems(items)[0];
    const event = featured(
      events.filter((x) =>
        x.occurrences?.some((o) => new Date(o.start_at) > new Date()),
      ),
      doc?.event_slug,
    );
    const book = featured(products, doc?.product_slug);
    if (event) {
      const next = event.occurrences.find(
        (o) => new Date(o.start_at) > new Date(),
      );
      target.append(
        div("rule"),
        div(
          "wrap section pair center",
          graphic(event, "poster"),
          col(
            kicker(event.category || "Events"),
            heading(event.title),
            text(event.description),
            B(date(next.start_at, event.timezone)),
            link("events", event.slug, "Choose a session"),
          ),
        ),
      );
    }
    if (book)
      target.append(
        div("rule"),
        div(
          "wrap section pair center",
          col(
            kicker("Shop"),
            heading(book.title),
            text(book.description),
            link("product", book.slug, "Explore product"),
          ),
          graphic(book, "book"),
        ),
      );
    const pages = activeItems(content).filter(
      (i) => i.slug !== "home" && i.kind !== "programme",
    );
    if (pages.length)
      target.append(
        div(
          "wrap section trio",
          ...pages.map((it) =>
            pane(
              heading(it.title, 3),
              text(it.description),
              link("program", it.slug, "Read more"),
            ),
          ),
        ),
      );
    if (doc?.body) target.append(div("wrap section article", doc.body));
    if (!doc?.form_slug && !forms.some((x) => x.slug === "free-business-audit"))
      hero.querySelector(".audit").href = "/forms";
  }
  const routes = {
    forms: ["forms", "Forms & surveys", formPage],
    survey: ["forms", "Forms & surveys", formPage],
    application: ["forms", "Applications", formPage],
    interest: ["forms", "Interest forms", formPage],
    booking: ["booking-types", "Book a consultation", booking],
    events: ["events", "Upcoming events", eventPage],
    product: ["products", "Shop", product],
    checkout: ["products", "Shop", product],
    program: ["content", "Talent development", programme],
  };
  function programme(it) {
    const body = col(
      intro(it.kind, it.title, it.description),
      div("article", it.body || ""),
    );
    const track = Object.hasOwn(tracks, it.slug) ? tracks[it.slug] : null;
    if (track)
      body.append(
        heading("What you’ll practise", 3),
        text(track[2]),
        heading("Your portfolio", 3),
        text(track[3]),
      );
    if (it.form_slug) {
      const cta = link("application", it.form_slug, "Register interest");
      if (track && it.form_slug === "programme-interest") {
        const slot = {
          "executive-assistant": 0,
          "business-development": 1,
          "social-media": 2,
        }[it.slug];
        cta.href += "&option=" + slot;
      }
      body.append(cta);
    }
    if (track && !it.hero_image)
      return split(
        body,
        el("img", {
          src: "/images/photo-" + track[0] + ".jpg",
          alt: track[1],
          class: "art",
        }),
      );
    if (it.link_slug) body.append(link("program", it.link_slug, "Read more"));
    if (it.hero_image) split(body, graphic(it, "poster"));
    else screen(body);
  }
  async function start() {
    if (page !== "index" && !routes[page]) return;
    try {
      const h = await req("/preview-status");
      if (
        h.preview !== true ||
        h.synthetic_only !== true ||
        h.live_payments !== false ||
        h.external_sends !== false
      )
        throw Error("Cannot verify preview mode.");
      ready = true;
      if (page === "index") return await home();
      if (page === "forms" && !slug) {const items=await list("forms");return screen(div("intake-form-shell",intro("Applications & inquiries","Apply, Inquire, or Get Started","Choose the form that fits your purpose. Preview accepts fictional details only."),intakeSelector(""),heading("Other published forms",3),...items.filter(i=>!["free-business-audit","career-application","internship-application"].includes(i.slug)&&!i.slug.startsWith("demo-")).map(i=>pane(heading(i.title,3),text(i.description),link("survey",i.slug,"Open form")))));}
      const [kind, title, display] = routes[page];
      if (slug) return display(await detail(kind, slug));
      const items = activeItems(
        await list(kind, kind === "content" ? "?kind=programme" : ""),
      );
      if (items.length === 1 && ["booking-types", "events"].includes(kind))
        return display(items[0]);
      const grid = div(
        kind === "products" || kind === "events" ? "pair shop" : "trio",
      );
      for (const it of items) {
        const box = pane();
        if (kind === "content" && Object.hasOwn(tracks, it.slug))
          box.append(
            el("img", {
              src: "/images/photo-" + tracks[it.slug][0] + ".jpg",
              alt: tracks[it.slug][1],
              class: "art",
            }),
          );
        if (kind === "events") box.append(graphic(it, "poster"));
        if (kind === "products")
          box.append(graphic(it, "book"), tag(it.kind), B(money(it)));
        box.append(heading(it.title, 3), text(it.description));
        if (kind === "events") {
          const upcoming = it.occurrences.filter(
            (o) => Date.parse(o.start_at) > Date.now(),
          );
          box.append(
            sub(
              upcoming.length
                ? date(upcoming[0].start_at, it.timezone)
                : "Previous event",
            ),
          );
        }
        box.append(
          link(
            {
              content: "program",
              forms: "survey",
              products: "product",
              events: "events",
              "booking-types": "booking",
            }[kind],
            it.slug,
            kind === "events"
              ? "View sessions"
              : kind === "forms"
                ? "Open form"
                : "View details",
          ),
        );
        grid.append(box);
      }
      screen(
        kicker("The AffluentAccelerators"),
        H(title),
        ...(kind === "forms"
          ? [
              text(
                "Request an audit, discuss a project or apply for a programme. Choose a form to get started.",
              ),
            ]
          : []),
        ...(kind === "content"
          ? [
              text(
                "Explore a three-month trainee track or visit Careers to find the 90-day programme, placements and progression.",
              ),
              a("All career pathways ↗", "/careers", "link"),
            ]
          : []),
        items.length ? grid : text("There are no published items here yet."),
      );
    } catch (e) {
      const retry = el("button", { class: "btn o", text: "Reload" });
      retry.onclick = () => location.reload();
      if (page === "index")
        document
          .getElementById("features")
          .append(
            div(
              "wrap section",
              text("Current listings could not load."),
              retry,
            ),
          );
      else
        screen(
          heading("This page is unavailable."),
          text(e.message),
          retry,
          a("Return home", "/", "link"),
        );
    }
  }
  void start();
})();
