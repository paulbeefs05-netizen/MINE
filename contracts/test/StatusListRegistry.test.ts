/**
 * Test delle liste di stato (attività 4.1): RF8, RNF2, RNF6.
 */
import { expect } from "chai";
import { ethers } from "hardhat";

const MIN = 131072n;

async function installa() {
  const [deployer, emittente, altroEmittente] = await ethers.getSigners();
  const Liste = await ethers.getContractFactory("StatusListRegistry");
  const liste = await Liste.deploy();
  return { liste, deployer, emittente, altroEmittente };
}

/**
 * Il contratto non legge una sola posizione: come il verificatore, il test legge
 * la parola da 256 bit che contiene la posizione e controlla il bit in locale.
 */
async function revocato(liste: Awaited<ReturnType<typeof installa>>["liste"], listId: number | bigint, indice: number | bigint) {
  const i = BigInt(indice);
  const [parola] = await liste.getWords(listId, i / 256n, 1);
  return ((parola >> (i % 256n)) & 1n) === 1n;
}

async function creaLista(liste: Awaited<ReturnType<typeof installa>>["liste"], chi: Awaited<ReturnType<typeof installa>>["emittente"], dimensione = MIN) {
  await liste.connect(chi).createList(dimensione);
  return Number(await liste.listCount());
}

describe("StatusListRegistry", () => {
  describe("RNF6: almeno 2^17 posizioni", () => {
    it("la dimensione minima è 131.072", async () => {
      const { liste } = await installa();
      expect(await liste.MIN_SIZE()).to.equal(MIN);
    });

    it("rifiuta liste più piccole o non multiple di 256", async () => {
      const { liste, emittente } = await installa();
      await expect(liste.connect(emittente).createList(MIN - 256n)).to.be.revertedWithCustomError(liste, "ListTooSmall");
      await expect(liste.connect(emittente).createList(MIN + 1n)).to.be.revertedWithCustomError(liste, "SizeNotMultipleOf256");
    });

    it("crea una lista di 2^17 posizioni con il chiamante come proprietario", async () => {
      const { liste, emittente } = await installa();
      await expect(liste.connect(emittente).createList(MIN)).to.emit(liste, "StatusListCreated").withArgs(1n, emittente.address, MIN);
      const l = await liste.getList(1);
      expect(l.owner).to.equal(emittente.address);
      expect(l.size).to.equal(MIN);
      expect(await liste.listsOf(emittente.address)).to.deep.equal([1n]);
    });
  });

  describe("Lettura della lista", () => {
    it("non offre la lettura di una sola posizione: la lista si legge per intero", async () => {
      const { liste, emittente } = await installa();
      expect(liste.interface.getFunction("isRevoked")).to.equal(null);
      const id = await creaLista(liste, emittente);
      await liste.connect(emittente).revokeBatch(id, [3, 70000]);
      const parole = await liste.getWords(id, 0, 1024);
      expect(parole.length).to.equal(512);
      expect(parole[0]).to.equal(1n << 3n);
      expect(parole[Math.floor(70000 / 256)]).to.equal(1n << BigInt(70000 % 256));
    });
  });

  describe("RF8: revoca di una credenziale", () => {
    it("una posizione nuova non è revocata; dopo la revoca sì", async () => {
      const { liste, emittente } = await installa();
      const id = await creaLista(liste, emittente);
      expect(await revocato(liste, id, 12345)).to.equal(false);
      await liste.connect(emittente).revoke(id, 12345);
      expect(await revocato(liste, id, 12345)).to.equal(true);
      expect(await revocato(liste, id, 12344)).to.equal(false);
      expect(await revocato(liste, id, 12346)).to.equal(false);
    });

    it("la revoca è idempotente e definitiva", async () => {
      const { liste, emittente } = await installa();
      const id = await creaLista(liste, emittente);
      await liste.connect(emittente).revoke(id, 7);
      await liste.connect(emittente).revoke(id, 7);
      expect(await revocato(liste, id, 7)).to.equal(true);
      expect((await liste.getWords(id, 0, 1))[0]).to.equal(1n << 7n);
      expect(liste.interface.getFunction("unrevoke")).to.equal(null);
    });

    it("gestisce la prima e l'ultima posizione", async () => {
      const { liste, emittente } = await installa();
      const id = await creaLista(liste, emittente);
      await liste.connect(emittente).revoke(id, 0);
      await liste.connect(emittente).revoke(id, MIN - 1n);
      expect(await revocato(liste, id, 0)).to.equal(true);
      expect(await revocato(liste, id, MIN - 1n)).to.equal(true);
      await expect(liste.connect(emittente).revoke(id, MIN)).to.be.revertedWithCustomError(liste, "IndexOutOfRange");
    });

    it("revoca in lotto, anche con posizioni ripetute e parole diverse", async () => {
      const { liste, emittente } = await installa();
      const id = await creaLista(liste, emittente);
      const indici = [3, 4, 255, 256, 257, 4, 90000];
      await expect(liste.connect(emittente).revokeBatch(id, indici)).to.emit(liste, "CredentialsRevoked").withArgs(id, indici.length);
      for (const i of indici) expect(await revocato(liste, id, i)).to.equal(true);
      expect(await revocato(liste, id, 5)).to.equal(false);
    });

    it("getWords restituisce le parole con i bit revocati", async () => {
      const { liste, emittente } = await installa();
      const id = await creaLista(liste, emittente);
      await liste.connect(emittente).revokeBatch(id, [0, 1, 256]);
      const parole = await liste.getWords(id, 0, 2);
      expect(parole[0]).to.equal(3n);
      expect(parole[1]).to.equal(1n);
      expect((await liste.getWords(id, 511, 10)).length).to.equal(1);
      expect((await liste.getWords(id, 512, 10)).length).to.equal(0);
    });
  });

  describe("RNF2: solo chi ha creato la lista può modificarla", () => {
    it("rifiuta la revoca da parte di un altro emittente", async () => {
      const { liste, emittente, altroEmittente } = await installa();
      const id = await creaLista(liste, emittente);
      await expect(liste.connect(altroEmittente).revoke(id, 1))
        .to.be.revertedWithCustomError(liste, "NotListOwner")
        .withArgs(altroEmittente.address, emittente.address);
      await expect(liste.connect(altroEmittente).revokeBatch(id, [1, 2])).to.be.revertedWithCustomError(liste, "NotListOwner");
      expect(await revocato(liste, id, 1)).to.equal(false);
    });

    it("ogni emittente modifica solo le proprie liste", async () => {
      const { liste, emittente, altroEmittente } = await installa();
      const a = await creaLista(liste, emittente);
      const b = await creaLista(liste, altroEmittente);
      await liste.connect(altroEmittente).revoke(b, 10);
      expect(await revocato(liste, a, 10)).to.equal(false);
      expect(await revocato(liste, b, 10)).to.equal(true);
    });

    it("rifiuta operazioni su liste inesistenti", async () => {
      const { liste, emittente } = await installa();
      await expect(liste.connect(emittente).revoke(99, 1)).to.be.revertedWithCustomError(liste, "UnknownList");
      await expect(liste.getWords(99, 0, 1)).to.be.revertedWithCustomError(liste, "UnknownList");
    });
  });
});
