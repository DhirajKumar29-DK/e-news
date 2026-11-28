import React from 'react';
import {
  FEATURED_INDIAN_STATES,
  OTHER_INDIAN_STATES,
  IndianStateMeta
} from '@/constants/indianStates';

interface StateOptionGroupsProps {
  emptyLabel?: string;
  states?: IndianStateMeta[];
}

/**
 * Shared option groups for Indian State dropdowns across CMS forms and /states filter.
 */
export const StateOptionGroups: React.FC<StateOptionGroupsProps> = ({
  emptyLabel = '— None (National / General) —',
  states
}) => {
  const featured = states ? states.filter((s) => s.featured) : FEATURED_INDIAN_STATES;
  const others = states ? states.filter((s) => !s.featured) : OTHER_INDIAN_STATES;

  return (
    <>
      <option value="">{emptyLabel}</option>
      {featured.length > 0 && (
        <optgroup label="Featured States">
          {featured.map((st) => (
            <option key={st.slug} value={st.slug}>
              {st.name} ({st.hindiName})
            </option>
          ))}
        </optgroup>
      )}
      {others.length > 0 && (
        <optgroup label="All States & Union Territories">
          {others.map((st) => (
            <option key={st.slug} value={st.slug}>
              {st.name} ({st.hindiName})
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
};
