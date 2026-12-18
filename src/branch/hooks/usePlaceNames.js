import { useMemo } from 'react';
import { useFetch, pageOf } from './useFetch';
import { referenceApi } from '../api/endpoints';

// City/district display names resolved from the public reference data
// by id — payloads that carry only city_id/district_id (branch,
// pickup shipments) must still show a human place name, never the raw
// id (owner's rule). Unknown ids resolve to null so callers can show
// a human fallback («غير محدد» / «—») instead.
export function usePlaceNames() {
  const ref = useFetch(() => referenceApi.cities());

  const { cityById, districtById } = useMemo(() => {
    const cities = new Map();
    const districts = new Map();
    pageOf(ref.data).items.forEach((c) => {
      cities.set(c.id, c.name_ar || c.name);
      (c.districts || []).forEach((d) => districts.set(d.id, d.name_ar || d.name));
    });
    return { cityById: cities, districtById: districts };
  }, [ref.data]);

  return {
    cityName: (id) => (id != null ? cityById.get(id) || null : null),
    districtName: (id) => (id != null ? districtById.get(id) || null : null),
  };
}
