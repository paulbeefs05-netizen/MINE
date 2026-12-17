// Tipi minimi della libreria @digitalbazaar/bbs-signatures (che non li fornisce).
declare module "@digitalbazaar/bbs-signatures" {
  type Suite = "BLS12-381-SHA-256" | "BLS12-381-SHAKE-256";
  export const CIPHERSUITES: { BLS12381_SHA256: Suite; BLS12381_SHAKE256: Suite };
  export function generateKeyPair(o?: { seed?: Uint8Array; ciphersuite?: Suite }): Promise<{ secretKey: Uint8Array; publicKey: Uint8Array }>;
  export function sign(o: { secretKey: Uint8Array; publicKey: Uint8Array; header: Uint8Array; messages: Uint8Array[]; ciphersuite?: Suite }): Promise<Uint8Array>;
  export function verifySignature(o: { publicKey: Uint8Array; signature: Uint8Array; header: Uint8Array; messages: Uint8Array[]; ciphersuite?: Suite }): Promise<boolean>;
  export function deriveProof(o: {
    publicKey: Uint8Array;
    signature: Uint8Array;
    header: Uint8Array;
    messages: Uint8Array[];
    presentationHeader: Uint8Array;
    disclosedMessageIndexes: number[];
    ciphersuite?: Suite;
  }): Promise<Uint8Array>;
  export function verifyProof(o: {
    publicKey: Uint8Array;
    proof: Uint8Array;
    header: Uint8Array;
    presentationHeader: Uint8Array;
    disclosedMessages: Uint8Array[];
    disclosedMessageIndexes: number[];
    ciphersuite?: Suite;
  }): Promise<boolean>;
}
