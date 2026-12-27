// The enquiry form a business pastes into its own website. Plain HTML and JavaScript, no libraries.
export const KEY_PLACEHOLDER = "PASTE_YOUR_INTEGRATION_KEY";
export const ENDPOINT_PLACEHOLDER = "https://YOUR-PROJECT.supabase.co/functions/v1/submit-website-lead";

const attr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function websiteSnippet(endpoint = ENDPOINT_PLACEHOLDER, key = KEY_PLACEHOLDER): string {
  return `<!-- EstateFlow enquiry form. The key below is visible to visitors; revoke it in EstateFlow if it is abused. -->
<form id="ef-enquiry" data-endpoint="${attr(endpoint)}" data-key="${attr(key)}" novalidate>
  <label>Full name *<input name="name" required maxlength="120" autocomplete="name"></label>
  <label>Email address<input name="email" type="email" maxlength="254" autocomplete="email"></label>
  <label>Phone number<input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>
  <p class="ef-hint">Give an email address or a phone number.</p>
  <label>Preferred property type
    <select name="property_type">
      <option value="">Any</option>
      <option>Apartment</option><option>Detached Duplex</option><option>Terrace</option>
      <option>Penthouse</option><option>Commercial</option><option>Land</option>
    </select>
  </label>
  <label>Preferred location<input name="location" maxlength="120"></label>
  <label>Budget<input name="budget" inputmode="numeric" maxlength="20"></label>
  <label>Message<textarea name="message" rows="4" maxlength="2000"></textarea></label>
  <div class="ef-trap" aria-hidden="true"><label>Leave this empty<input name="company_website" tabindex="-1" autocomplete="off"></label></div>
  <button type="submit">Send enquiry</button>
  <p class="ef-status" role="status" aria-live="polite"></p>
</form>

<style>
  #ef-enquiry { display: grid; gap: 12px; max-width: 420px; font: 15px/1.4 system-ui, sans-serif; }
  #ef-enquiry label { display: grid; gap: 4px; font-weight: 600; }
  #ef-enquiry input, #ef-enquiry select, #ef-enquiry textarea { font: inherit; padding: 8px 10px; border: 1px solid #c5cbd6; border-radius: 6px; }
  #ef-enquiry button { font: inherit; font-weight: 600; padding: 10px; border: 0; border-radius: 6px; background: #12284b; color: #fff; cursor: pointer; }
  #ef-enquiry button:disabled { opacity: .6; cursor: default; }
  #ef-enquiry .ef-hint { margin: -6px 0 0; font-size: 13px; color: #5b6475; }
  #ef-enquiry .ef-status { margin: 0; font-weight: 600; }
  #ef-enquiry .ef-trap { position: absolute; left: -9999px; }
</style>

<script>
(function () {
  var form = document.getElementById("ef-enquiry");
  var status = form.querySelector(".ef-status");
  var button = form.querySelector("button");
  var sending = false;

  function show(text, ok) {
    status.textContent = text;
    status.style.color = ok ? "#15803d" : "#b91c1c";
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (sending) return;
    var data = { key: form.getAttribute("data-key") };
    new FormData(form).forEach(function (value, field) { data[field] = String(value).trim(); });
    if (!data.name) return show("Please enter your full name.", false);
    if (!data.email && !data.phone) return show("Please give an email address or a phone number.", false);

    sending = true;
    button.disabled = true;
    show("Sending...", true);
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 20000);

    fetch(form.getAttribute("data-endpoint"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: controller.signal
    })
      .then(function (response) { return response.json(); })
      .then(function (result) {
        if (!result.ok) return show(result.error || "We could not send your enquiry.", false);
        form.reset();
        show("Thank you. Your enquiry has been received.", true);
        document.dispatchEvent(new CustomEvent("estateflow:sent"));
      })
      .catch(function () { show("We could not send your enquiry. Please check your connection and try again.", false); })
      .finally(function () { clearTimeout(timer); sending = false; button.disabled = false; });
  });
})();
</script>
`;
}
