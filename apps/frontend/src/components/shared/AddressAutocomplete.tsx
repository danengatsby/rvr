import { useEffect, useId, useRef, useState } from 'react';
import type { PlaceSuggestion, ResolvedPlace } from '@taxi/shared';

export type AddressValue = {
  address: string;
  lat?: number;
  lng?: number;
};

type AddressAutocompleteProps = {
  id: string;
  value: AddressValue;
  onChange: (value: AddressValue) => void;
  search: (query: string, sessionToken: string) => Promise<PlaceSuggestion[]>;
  resolve: (placeId: string, sessionToken: string) => Promise<ResolvedPlace>;
  placeholder?: string;
  autoFocus?: boolean;
};

const MIN_QUERY_LENGTH = 3;
const DEBOUNCE_MS = 250;

// Groups one search's requests for Google billing; randomUUID needs HTTPS, which the site uses.
const newSessionToken = () => crypto.randomUUID();

/**
 * Address field with suggestions. Choosing a suggestion stores coordinates, so the ride needs
 * no geocoding later; typing freely still works when the search service is unavailable.
 */
export const AddressAutocomplete = ({
  id,
  value,
  onChange,
  search,
  resolve,
  placeholder,
  autoFocus,
}: AddressAutocompleteProps) => {
  const listId = useId();
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isSearchUnavailable, setIsSearchUnavailable] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const sessionTokenRef = useRef<string | null>(null);
  const latestQueryRef = useRef('');
  const hasCoordinates = typeof value.lat === 'number' && typeof value.lng === 'number';

  useEffect(() => {
    const query = value.address.trim();

    if (hasCoordinates || isSearchUnavailable || query.length < MIN_QUERY_LENGTH) {
      setSuggestions([]);
      return;
    }

    latestQueryRef.current = query;
    const timer = window.setTimeout(async () => {
      sessionTokenRef.current ??= newSessionToken();

      try {
        const results = await search(query, sessionTokenRef.current);

        if (latestQueryRef.current === query) {
          setSuggestions(results);
          setActiveIndex(results.length > 0 ? 0 : -1);
        }
      } catch {
        // Without the search service the field keeps working as plain text.
        setIsSearchUnavailable(true);
        setSuggestions([]);
      }
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [value.address, hasCoordinates, isSearchUnavailable, search]);

  const choose = async (suggestion: PlaceSuggestion) => {
    const sessionToken = sessionTokenRef.current ?? newSessionToken();
    setIsOpen(false);
    setIsResolving(true);

    try {
      const place = await resolve(suggestion.placeId, sessionToken);
      onChange({ address: place.address, lat: place.lat, lng: place.lng });
    } catch {
      onChange({ address: [suggestion.mainText, suggestion.secondaryText].filter(Boolean).join(', ') });
    } finally {
      // The session ends with the details lookup; the next search starts a new one.
      sessionTokenRef.current = null;
      setIsResolving(false);
      setSuggestions([]);
    }
  };

  const showList = isOpen && suggestions.length > 0;

  return (
    <div className="address-autocomplete">
      <input
        id={id}
        className="input"
        value={value.address}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        onChange={(event) => {
          onChange({ address: event.target.value });
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => window.setTimeout(() => setIsOpen(false), 150)}
        onKeyDown={(event) => {
          if (!showList) {
            return;
          }

          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActiveIndex((index) => (index + 1) % suggestions.length);
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
          } else if (event.key === 'Enter' && activeIndex >= 0) {
            event.preventDefault();
            void choose(suggestions[activeIndex]);
          } else if (event.key === 'Escape') {
            setIsOpen(false);
          }
        }}
      />
      {hasCoordinates ? <span className="address-status address-status-ok">✓ Adresă găsită pe hartă</span> : null}
      {isResolving ? <span className="address-status">Se preia adresa...</span> : null}
      {isSearchUnavailable && !hasCoordinates ? (
        <span className="address-status">Sugestiile nu sunt disponibile; scrie adresa completă, cu localitatea.</span>
      ) : null}
      {showList ? (
        <ul className="address-suggestions" id={listId} role="listbox">
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.placeId}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              className={index === activeIndex ? 'address-suggestion address-suggestion-active' : 'address-suggestion'}
              onMouseDown={(event) => {
                event.preventDefault();
                void choose(suggestion);
              }}
            >
              <strong>{suggestion.mainText}</strong>
              {suggestion.secondaryText ? <span>{suggestion.secondaryText}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};
