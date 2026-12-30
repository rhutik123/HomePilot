const home = document.querySelector('#home-switch');
home?.addEventListener('change', () => location.assign('/dashboard/?household=' + home.value));
const drawer = document.querySelector('#mobile-drawer');
document.addEventListener('keydown', e => {
    if (!drawer || drawer.inert) return;
    if (e.key === 'Escape') toggleMobileDrawer();
    if (e.key !== 'Tab') return;
    const focus = [...drawer.querySelectorAll('a,button')].filter(el=>el.offsetWidth);
    if (e.shiftKey && document.activeElement === focus[0]) {
        e.preventDefault();
        focus.at(-1).focus();
    } else if (!e.shiftKey && document.activeElement === focus.at(-1)) {
        e.preventDefault();
        focus[0].focus();
    }
});
document.querySelectorAll('select[data-value]').forEach(el => {
    if ([...el.options].some(o=>o.value===el.dataset.value)) el.value=el.dataset.value;
});
document.querySelectorAll('main table').forEach(table=>{
    const labels=[...table.querySelectorAll('thead th')].map(th=>th.textContent.trim());
    table.querySelectorAll('tbody tr').forEach(row=>[...row.cells].forEach((cell,i)=>{
        if (cell.colSpan===1) cell.dataset.label=labels[i] || '';
    }));
});
document.querySelectorAll('input:not([type=hidden]),select,textarea').forEach((field,i)=>{
    if (field.labels?.length || field.hasAttribute('aria-label')) return;
    const label=field.previousElementSibling?.closest('label') || field.parentElement.querySelector(':scope > label');
    if (label && !label.htmlFor) {
        field.id ||= 'field-'+i;
        label.htmlFor=field.id;
    } else field.setAttribute('aria-label', (field.name || field.placeholder || 'Value').replaceAll('_',' '));
});
const pay = document.querySelector('#record');
pay?.addEventListener('submit', e=>{
    const f=pay.elements;
    if (!confirm(['Record ₹'+f.amount.value+' for '+pay.dataset.provider+'?',
        home.selectedOptions[0].textContent+' · '+pay.dataset.payer,
        f.payment_date.value+' · '+f.payment_method.selectedOptions[0].textContent,
        'No money will be transferred.'].join('\n'))) e.preventDefault();
});
const file = document.querySelector('[name=bill_files]');
if (file) {
    const area=file.closest('form').parentElement;
    area.addEventListener('dragover', e=>e.preventDefault());
    area.addEventListener('drop', e=>{
        e.preventDefault();
        if (e.dataTransfer.files.length) file.files=e.dataTransfer.files;
    });
}
if (matchMedia('(min-width:1024px)').matches) document.querySelectorAll('.threads').forEach(el=>el.open=true);
document.querySelectorAll('a[href]').forEach(a=>{
    if (a.pathname===location.pathname) a.setAttribute('aria-current','page');
});

const rupees = new Intl.NumberFormat('en-IN', {minimumFractionDigits:2,maximumFractionDigits:2});
document.querySelectorAll('.stats strong,.billrow b,.billrow span').forEach(node=>{
    if (!node.childElementCount) node.textContent=node.textContent.replace(/₹([0-9]+(?:[.][0-9]+)?)/g,(_,n)=>'₹'+rupees.format(Number(n)));
});

if (matchMedia('(min-width: 901px)').matches) document.querySelectorAll('.billfilters').forEach(el=>el.open=true);
