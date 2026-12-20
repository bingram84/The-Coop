import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { makeId, type MemberRole, type RabbitBreedingStatus } from '../types';
import { litterTargetDate } from './rabbitDates';

export interface HutchInput { name: string; notes: string }
export interface RabbitInput {
  hutchId: string;
  name: string;
  breed: string;
  sex: 'doe' | 'buck' | 'unknown';
  breedingStatus: RabbitBreedingStatus;
  bredDate: string;
  notes: string;
}
export interface LitterInput {
  hutchId: string;
  damId: string;
  sireId: string;
  birthDate: string;
  kitCount: number;
  targetAgeWeeks: number;
  notes: string;
}

export async function saveHutch(farmId: string, uid: string, input: HutchInput, id?: string): Promise<void> {
  const name = input.name.trim();
  const notes = input.notes.trim();
  if (!name || name.length > 64 || notes.length > 500) throw new Error('Enter a hutch name (up to 64 characters) and notes (up to 500 characters).');
  const ref = doc(db, 'farms', farmId, 'hutches', id || makeId('hutch'));
  if (id) await updateDoc(ref, { name, notes, updatedAt: serverTimestamp() });
  else await setDoc(ref, { farmId, name, notes, createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

export async function saveRabbit(farmId: string, uid: string, userName: string, role: MemberRole, input: RabbitInput, id?: string): Promise<void> {
  const name = input.name.trim();
  const breed = input.breed.trim();
  const notes = input.notes.trim();
  if (!name || name.length > 60 || breed.length > 64 || notes.length > 500 || !input.hutchId ||
      (input.bredDate && !litterTargetDate(input.bredDate, 1))) {
    throw new Error('Enter a valid rabbit name, hutch and breeding date.');
  }
  const ref = doc(db, 'farms', farmId, 'rabbits', id || makeId('rabbit'));
  const fields = { ...input, name, breed, notes, updatedAt: serverTimestamp() };
  if (id) await updateDoc(ref, fields);
  else await setDoc(ref, {
    farmId, ...fields, createdBy: uid, createdByName: userName.trim().slice(0, 80) || 'Member',
    verificationStatus: role === 'owner' ? 'verified' : 'pending',
    verifiedBy: role === 'owner' ? uid : '', createdAt: serverTimestamp(),
  });
}

export async function saveLitter(farmId: string, uid: string, userName: string, role: MemberRole, input: LitterInput, id?: string): Promise<void> {
  const notes = input.notes.trim();
  if (!input.hutchId || !Number.isInteger(input.kitCount) || input.kitCount < 1 || input.kitCount > 100 ||
      !litterTargetDate(input.birthDate, input.targetAgeWeeks) || notes.length > 500) {
    throw new Error('Enter a hutch, birth date, kit count and target age in weeks.');
  }
  const ref = doc(db, 'farms', farmId, 'rabbitLitters', id || makeId('litter'));
  const fields = { ...input, notes, updatedAt: serverTimestamp() };
  if (id) await updateDoc(ref, fields);
  else await setDoc(ref, {
    farmId, ...fields, createdBy: uid, createdByName: userName.trim().slice(0, 80) || 'Member',
    verificationStatus: role === 'owner' ? 'verified' : 'pending',
    verifiedBy: role === 'owner' ? uid : '', createdAt: serverTimestamp(),
  });
}

export async function deleteHutch(farmId: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'farms', farmId, 'hutches', id));
}
