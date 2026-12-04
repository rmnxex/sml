const productSwitch = document.querySelector('.product-switch');
const productButtons = [...productSwitch.querySelectorAll('button')];

function showProducts(selected) {
  for (const button of productButtons) {
    const isSelected = button === selected;
    button.setAttribute('aria-pressed', String(isSelected));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !isSelected;
  }
}

showProducts(productButtons[0]);
productSwitch.hidden = false;
for (const button of productButtons) {
  button.addEventListener('click', () => showProducts(button));
}
