import {
  buildPostalCityOptions,
  buildPostalOfficeOptions,
  filterAutocompleteOptions,
  filterPostalOfficeOptions
} from './lib/autocomplete.js?v=2.4.24';

/**
 * Pristupačni autocomplete bez izvornog <datalist> elementa, čiji izgled nije
 * moguće dosljedno prilagoditi svim preglednicima.
 */
export function attachAutocomplete(input, {
  listbox,
  getOptions,
  getLabel,
  onSelect,
  limit = 8,
  getLimit
}) {
  const root = input.closest('.autocomplete-field');
  let visibleOptions = [];
  let activeIndex = -1;

  const close = () => {
    listbox.classList.add('is-hidden');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    activeIndex = -1;
  };

  const setActive = (index) => {
    if (!visibleOptions.length) return;
    activeIndex = (index + visibleOptions.length) % visibleOptions.length;
    const options = [...listbox.querySelectorAll('[role="option"]')];
    options.forEach((element, optionIndex) => {
      const active = optionIndex === activeIndex;
      element.setAttribute('aria-selected', String(active));
      if (active) {
        input.setAttribute('aria-activedescendant', element.id);
        element.scrollIntoView({ block: 'nearest' });
      }
    });
  };

  const render = () => {
    const visibleLimit = typeof getLimit === 'function' ? getLimit(input.value) : limit;
    visibleOptions = getOptions(input.value).slice(0, visibleLimit);
    listbox.replaceChildren();
    activeIndex = -1;

    if (!visibleOptions.length) {
      close();
      return;
    }

    visibleOptions.forEach((option, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'autocomplete__option';
      button.id = `${listbox.id}-option-${index}`;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', 'false');
      button.tabIndex = -1;
      button.textContent = getLabel(option);
      button.dataset.optionIndex = String(index);
      listbox.append(button);
    });

    listbox.classList.remove('is-hidden');
    input.setAttribute('aria-expanded', 'true');
  };

  const select = (index) => {
    const option = visibleOptions[index];
    if (!option) return;
    onSelect(option);
    close();
  };

  input.addEventListener('focus', render);
  input.addEventListener('input', render);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (listbox.classList.contains('is-hidden')) render();
      setActive(activeIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (listbox.classList.contains('is-hidden')) render();
      setActive(activeIndex < 0 ? visibleOptions.length - 1 : activeIndex - 1);
    } else if (event.key === 'Enter' && !listbox.classList.contains('is-hidden') && activeIndex >= 0) {
      event.preventDefault();
      select(activeIndex);
    } else if (event.key === 'Escape') {
      close();
    }
  });

  // Sprječava gubitak fokusa prije obrade klika na prijedlog.
  listbox.addEventListener('pointerdown', (event) => {
    if (event.target.closest('[role="option"]')) event.preventDefault();
  });
  listbox.addEventListener('click', (event) => {
    const optionButton = event.target.closest('[role="option"]');
    if (optionButton) select(Number(optionButton.dataset.optionIndex));
  });
  document.addEventListener('pointerdown', (event) => {
    if (root && !root.contains(event.target)) close();
  });
  input.addEventListener('blur', () => {
    // Omogućuje odabir prijedloga mišem; pointerdown iznad sprječava blur.
    if (!root?.contains(document.activeElement)) close();
  });

  return { close, render };
}

export { buildPostalCityOptions, buildPostalOfficeOptions, filterAutocompleteOptions, filterPostalOfficeOptions };
