/* =====================================================================
   nav.js – แถบหัว+เมนูติดด้านบน: เลื่อนไปยังหัวข้อ และไฮไลต์เมนูของหัวข้อที่กำลังดู
   ===================================================================== */
(function () {
  const bar = document.getElementById('stickyBar');
  const nav = document.getElementById('mainNav');
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const offset = () => bar.offsetHeight + 12;

  // คลิกเมนู → เลื่อนไปหัวข้อ โดยเว้นระยะไม่ให้แถบด้านบนบัง
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    const target = id === 'top' ? document.body : document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    const y = id === 'top' ? 0 : target.getBoundingClientRect().top + window.scrollY - offset();
    window.scrollTo({ top: y, behavior: 'smooth' });
    history.replaceState(null, '', '#' + id);
    setActive(id);
  });

  // ไฮไลต์เมนูตามหัวข้อที่อยู่บนจอ + เงาแถบเมื่อเลื่อนลง
  function setActive(id) {
    links.forEach(l => {
      const on = l.getAttribute('href') === '#' + id;
      l.classList.toggle('active', on);
      if (on && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: l.offsetLeft - nav.clientWidth / 2 + l.offsetWidth / 2, behavior: 'smooth' });
    });
  }
  function onScroll() {
    bar.classList.toggle('scrolled', window.scrollY > 10);
    let current = links[0] && links[0].getAttribute('href').slice(1);
    for (const l of links) {
      const sec = document.getElementById(l.getAttribute('href').slice(1));
      if (sec && sec.offsetParent !== null && sec.getBoundingClientRect().top - offset() - 4 <= 0) current = sec.id;
    }
    if ((window.innerHeight + window.scrollY) >= document.body.scrollHeight - 2) current = links.at(-1).getAttribute('href').slice(1);
    if (current !== onScroll.last) { onScroll.last = current; setActive(current); }
  }
  window.addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });
  window.addEventListener('load', () => {
    onScroll();
    const id = location.hash.slice(1);
    if (id && document.getElementById(id)) setTimeout(() => window.scrollTo({ top: document.getElementById(id).getBoundingClientRect().top + window.scrollY - offset() }), 300);
  });
})();
