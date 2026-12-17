/* Preferência apenas visual, sem dados de autenticação. */
(()=>{const key="ensps-planning-theme",body=document.body,btn=document.getElementById("planningTheme");if(!body.classList.contains("planning-shell")||!btn)return;
function apply(value){const light=value==="light";body.dataset.planningTheme=light?"light":"dark";btn.textContent=light?"Tema escuro":"Tema claro";btn.setAttribute("aria-label",light?"Ativar tema escuro":"Ativar tema claro");btn.setAttribute("aria-pressed",String(light))}
let value="dark";try{value=localStorage.getItem(key)||"dark"}catch{}apply(value);
btn.addEventListener("click",()=>{const next=body.dataset.planningTheme==="light"?"dark":"light";apply(next);try{localStorage.setItem(key,next)}catch{}});
window.addEventListener("storage",e=>{if(e.key===key)apply(e.newValue||"dark")});
})();