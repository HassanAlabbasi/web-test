import { useMemo } from 'react';
import { useFetch, pageOf } from './useFetch';
import { employeesApi, referenceApi } from '../api/endpoints';
import { branchDisplayName } from '../utils/labels';
import { useAuth } from '../auth/AuthContext';

// Resolves the logged-in user's own branch.
//
// - Employee: GET /employee/profile (role:employee) → employee.branch_id.
// - Branch manager: /employee/profile is employee-only, so the branch is
//   read from GET /employees — the backend forces the list to the
//   manager's own branch server-side, so every row carries the same
//   branch_id. If the branch has no employee rows yet, the branch is
//   unknown and the caller must show a hint instead of guessing.
//
// Branch display data (name, delivery price, …) comes from the public
// reference endpoint — BranchController itself is admin-only, so the
// manager profile page is read-only.
export function useMyBranch() {
  const { isEmployee, isBranchManager } = useAuth();

  const profile = useFetch(() => (isEmployee ? employeesApi.myProfile() : Promise.resolve(null)), [isEmployee]);
  const employees = useFetch(
    () => (isBranchManager ? employeesApi.list(1, 1) : Promise.resolve(null)),
    [isBranchManager],
  );
  const branchesRef = useFetch(() => referenceApi.branches());
  const citiesRef = useFetch(() => referenceApi.cities());

  const branchId = isEmployee
    ? profile.data?.employee?.branch_id ?? null
    : pageOf(employees.data).items[0]?.branch_id ?? null;

  const branch = useMemo(
    () => (branchesRef.data?.data || []).find((b) => b.id === branchId) || null,
    [branchesRef.data, branchId],
  );

  // Arabic branch name for display — never the stored code («taiz-city»).
  const branchName = useMemo(() => {
    if (!branch) return null;
    const cities = citiesRef.data?.data || [];
    const city = cities.find((c) => c.id === branch.city_id);
    const district = (city?.districts || []).find((d) => d.id === branch.district_id)
      || cities.flatMap((c) => c.districts || []).find((d) => d.id === branch.district_id);
    return branchDisplayName(
      branch,
      () => city?.name_ar || city?.name || null,
      () => district?.name_ar || district?.name || null,
    );
  }, [branch, citiesRef.data]);

  return {
    branchId,
    branch,
    branchName,
    loading: profile.loading || employees.loading || branchesRef.loading,
    error: profile.error || employees.error || branchesRef.error,
    reload: () => { profile.reload(); employees.reload(); branchesRef.reload(); },
  };
}

// All reference branches (for destination selects etc.).
export function useReferenceBranches() {
  const ref = useFetch(() => referenceApi.branches());
  return { branches: ref.data?.data || [], loading: ref.loading, error: ref.error };
}
