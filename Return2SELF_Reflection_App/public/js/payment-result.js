(async function () {
  "use strict";
  const {api,el,params,requireUser,render,showError}=window.R2S;
  try {
    await requireUser();
    const reference=params().get("reference") || params().get("trxref");
    const status=el("p",{class:"notice",role:"status",text:"Checking your payment with Paystack…"});
    const retry=el("button",{type:"button",class:"btn btn-outline",text:"Check payment again"});
    const back=el("a",{href:"cart.html",class:"btn btn-link",text:"Return to shopping cart"});
    async function check() {
      retry.disabled=true;
      status.className="notice";
      status.textContent="Checking your payment with Paystack…";
      try {
        if (!reference) throw new Error("No payment reference was supplied.");
        const result=await api("/paystack/verify",{method:"POST",body:{reference}});
        if (result.status==="paid") {
          status.textContent="Payment verified. Your Premium access is ready.";
          back.href="premium.html"; back.textContent="Manage Premium";
          retry.hidden=true;
        } else if (result.status==="failed") {
          status.textContent="Payment was not completed. Return to your cart to try again.";
          retry.hidden=true;
        } else status.textContent="We have not yet confirmed your payment. Check again or contact support before making another payment.";
      } catch (err) { status.className="error";status.textContent=err.message; }
      retry.disabled=false;
    }
    retry.addEventListener("click",check);
    render(el("h1",{class:"title",text:"Payment confirmation"}),status,retry,back);
    await check();
  } catch(err){showError(err);}
})();
