"use strict";
const $ = id => document.getElementById(id);
const rand = (a,b) => Math.floor(Math.random()*(b-a+1))+a;
const showToast = (msg,d=2200)=>{const t=$("toast");if(t){t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),d);}};

function showScreen(id){document.querySelectorAll(".screen").forEach(s=>s.classList.remove("active"));const t=$(id);if(t)t.classList.add("active");}

let currentUser = null;
const saved = Sensed.loadSession();
// Sin sesión: se juega como invitado temporal (sin redirección, accesible para cualquier visitante)
currentUser = saved || { username: "Invitado_" + rand(1000, 9999), isGuest: true, token: null };
showScreen("screen-time-home");

let sessionScore=0;
const updateNav=()=>{if($("nav-score"))$("nav-score").textContent=sessionScore+" pts";};

let timeTarget=0,timeStart=0,timeState="waiting",timeTimeout,timeRound=0,timeTotal=0;

$("btn-time-start").addEventListener("click",()=>{timeRound=0;timeTotal=0;showScreen("screen-time-game");initRound();});

function initRound(){
    if(timeRound>=5){
        Sensed.saveScore(currentUser,"tiempo",timeTotal).then(ok => {
            if(!currentUser.isGuest) showToast(ok ? "¡Puntuación guardada! 🏆" : "No se pudo guardar. Inicia sesión de nuevo para entrar en el ranking.", ok ? 2000 : 4000);
        });
        sessionScore+=timeTotal; updateNav();
        showScreen("screen-time-home");return;
    }
    $("time-round-num").textContent=timeRound+1;
    clearTimeout(timeTimeout);
    timeTarget=rand(1500,5500);
    $("time-target").textContent=(timeTarget/1000).toFixed(2)+"s";
    $("time-result-text").textContent="";
    const btn=$("btn-time-action");
    btn.style.backgroundColor="var(--accent)";btn.style.color="#000";
    $("time-btn-title").textContent="EMPEZAR";
    $("time-btn-sub").textContent="Haz clic para iniciar";
    timeState="waiting";
}

$("btn-time-action").addEventListener("click",()=>{
    const btn=$("btn-time-action"),res=$("time-result-text");
    if(timeState==="waiting"){
        timeStart=Date.now();timeState="running";
        btn.style.backgroundColor="var(--danger)";btn.style.color="#fff";
        $("time-btn-title").textContent="DETENER";
        $("time-btn-sub").textContent="Haz clic para parar";
        res.textContent="Contando...";res.style.color="var(--text2)";
    }else if(timeState==="running"){
        const elapsed=Date.now()-timeStart;timeState="result";
        const diff=elapsed-timeTarget,abs=Math.abs(diff);
        const str=(diff>0?"+":"")+(diff/1000).toFixed(2)+"s";
        btn.style.backgroundColor="var(--bg3)";btn.style.color="var(--text)";
        $("time-btn-title").textContent=(elapsed/1000).toFixed(2)+"s";
        $("time-btn-sub").textContent="Tu tiempo";
        let pts=0;
        if(abs<=50){res.textContent=`¡PERFECTO! (${str}) 🔥`;res.style.color="var(--success)";pts=20;}
        else if(abs<=200){res.textContent=`¡Muy preciso! (${str}) ⚡`;res.style.color="var(--accent)";pts=10;}
        else{res.textContent=`Demasiado lejos (${str}) 💀`;res.style.color="var(--danger)";}
        timeTotal+=pts;timeRound++;
        timeTimeout=setTimeout(initRound,2500);
    }
});

window.addEventListener("keydown",e=>{if(e.code==="Space"){e.preventDefault();$("btn-time-action").click();}});
