import { doc, onSnapshot, type Firestore } from 'firebase/firestore';
import type { Farm, MemberRole, UserProfile } from '../types';

export type AvailableFarm = { id: string; name: string; role: MemberRole };

export function watchAvailableFarms(
  db: Firestore,
  uid: string,
  profile: Pick<UserProfile, 'defaultFarmId' | 'joinedFarmIds'>,
  onChange: (farms: AvailableFarm[]) => void,
  onError: (error: Error) => void
): () => void {
  const farms = new Map<string, AvailableFarm>();
  const publish = () => onChange(Array.from(farms.values()));
  const cleanups = profile.joinedFarmIds.map((farmId) => {
    let unsubscribeFarm: (() => void) | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let memberActive = false;
    let disposed = false;
    const removeFarm = () => {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = undefined;
      unsubscribeFarm?.();
      unsubscribeFarm = undefined;
      farms.delete(farmId);
      if (!disposed) publish();
    };
    const listenToFarm = () => {
      if (unsubscribeFarm || disposed) return;
      unsubscribeFarm = onSnapshot(
        doc(db, 'farms', farmId),
        (snap) => {
          if (!snap.exists()) {
            removeFarm();
            return;
          }
          const data = snap.data() as Pick<Farm, 'name' | 'ownerId'>;
          farms.set(farmId, {
            id: farmId,
            name: data.name,
            role: data.ownerId === uid ? 'owner' : 'worker',
          });
          publish();
        },
        (error) => {
          const retry = farmId !== profile.defaultFarmId && error.code === 'permission-denied' && memberActive;
          if (!retry && (farmId === profile.defaultFarmId || error.code !== 'permission-denied')) onError(error);
          removeFarm();
          if (retry && !disposed) retryTimer = setTimeout(listenToFarm, 1000);
        }
      );
    };

    if (farmId === profile.defaultFarmId) {
      listenToFarm();
      return () => { disposed = true; removeFarm(); };
    }

    const unsubscribeMember = onSnapshot(
      doc(db, 'farms', farmId, 'members', uid),
      (snap) => {
        memberActive = snap.exists() && snap.data().status === 'active';
        if (memberActive) listenToFarm();
        else removeFarm();
      },
      (error) => {
        onError(error);
        removeFarm();
      }
    );
    return () => {
      disposed = true;
      unsubscribeMember();
      removeFarm();
    };
  });
  return () => cleanups.forEach((cleanup) => cleanup());
}
