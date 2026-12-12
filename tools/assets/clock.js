module.exports = function steppedClock() {
  let now = 1000; const q = [];
  performance.now = () => now;
  window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.__advance = (ms) => { now += ms; const run = q.splice(0); for (const cb of run) cb(now); };
  document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style');
    st.textContent = '*{cursor:none!important}';
    document.head.appendChild(st);
  });
};
