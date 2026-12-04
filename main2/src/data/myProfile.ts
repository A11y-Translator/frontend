// 내 프로필 (사진 · 보여 줄 이메일) — 백엔드에 프로필 수정 API 가 없어서 이 브라우저에만 저장해요 (데모)
//  - 사람마다(로그인한 계정 id) 따로 저장
//  - 사진은 작게(128px) 줄여서 저장 → 아바타 자리에 내 사진이 보여요
//  - 이메일은 화면에 보여 줄 연락용 이메일만 바뀌어요 (로그인 이메일은 그대로)
//  - GitHub 아이디는 data/people.ts 에 따로 있어요
import { useSyncExternalStore } from "react";
import { readJSON, writeJSON } from "@/api/storage";
import { getSession, useSession } from "./sessionStore";

export interface MyProfile {
  email?: string;
  /** data:image/jpeg;base64,… (128px) */
  photo?: string;
}

const KEY = "oreum:my-profile:v1";
type Store = Record<string, MyProfile>;

let store: Store = (() => {
  const v = readJSON(KEY);
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Store) : {};
})();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

const EMPTY: MyProfile = {};
export function getMyProfile(): MyProfile {
  const id = getSession()?.user.id;
  return (id && store[id]) || EMPTY;
}

export function useMyProfile(): MyProfile {
  useSession();
  return useSyncExternalStore(subscribe, getMyProfile);
}

/** 바꾼 칸만 넣어요. 빈 글자 · null 이면 그 칸을 지워요 */
export function setMyProfile(patch: { email?: string | null; photo?: string | null }) {
  const id = getSession()?.user.id;
  if (!id) return;
  const next: MyProfile = { ...store[id] };
  for (const k of ["email", "photo"] as const) {
    if (!(k in patch)) continue;
    const v = patch[k];
    if (v) next[k] = v;
    else delete next[k];
  }
  store = { ...store, [id]: next };
  writeJSON(KEY, store);
  listeners.forEach((l) => l());
}

/** 이 이름이 나면 내 사진 (아바타에서 씀) */
export function usePhotoOf(name: string): string | undefined {
  const me = useSession()?.user;
  const profile = useMyProfile();
  return me && me.name === name ? profile.photo : undefined;
}

/** 고른 사진 파일 → 가운데를 잘라 128px 정사각형 JPEG */
export function shrinkPhoto(file: File, size = 128): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("사진을 읽지 못했어요"));
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("사진 파일을 열지 못했어요"));
    };
    img.src = url;
  });
}
