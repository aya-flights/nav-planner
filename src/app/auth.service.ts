import { Injectable, computed, signal } from '@angular/core';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth } from './firebase';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  readonly currentUser = signal<User | null>(null);
  readonly loading = signal<boolean>(true);
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly displayName = computed(
    () => this.currentUser()?.displayName || this.currentUser()?.email || 'Pilot'
  );
  readonly photoUrl = computed(() => this.currentUser()?.photoURL || null);
  readonly uid = computed(() => this.currentUser()?.uid || null);

  constructor() {
    onAuthStateChanged(auth, (user) => {
      this.currentUser.set(user);
      this.loading.set(false);
    });
  }

  async loginWithGoogle(): Promise<User> {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    return result.user;
  }

  async logout(): Promise<void> {
    await signOut(auth);
  }
}
