/**
 * Test del registro degli emittenti fidati (attività 4.1): RF1, RF2, RNF1, RNF13.
 */
import { expect } from "chai";
import { ethers } from "hardhat";

const JWK = JSON.stringify({ kty: "EC", crv: "P-256", x: "x-di-prova", y: "y-di-prova" });
const DID = "did:web:universita.example";

async function installa() {
  const [deployer, ente, altroEnte, emittente, estraneo, emittente2] = await ethers.getSigners();
  const Registro = await ethers.getContractFactory("IssuerRegistry");
  const registro = await Registro.deploy([ente.address, altroEnte.address]);
  return { registro, deployer, ente, altroEnte, emittente, estraneo, emittente2 };
}

describe("IssuerRegistry", () => {
  it("riconosce gli enti di accreditamento fissati alla creazione", async () => {
    const { registro, ente, altroEnte, estraneo } = await installa();
    expect(await registro.isAccreditationBody(ente.address)).to.equal(true);
    expect(await registro.isAccreditationBody(altroEnte.address)).to.equal(true);
    expect(await registro.isAccreditationBody(estraneo.address)).to.equal(false);
    expect(await registro.accreditationBodies()).to.deep.equal([ente.address, altroEnte.address]);
  });

  it("rifiuta la creazione senza enti o con enti duplicati", async () => {
    const [, ente] = await ethers.getSigners();
    const Registro = await ethers.getContractFactory("IssuerRegistry");
    await expect(Registro.deploy([])).to.be.revertedWithCustomError(Registro, "InvalidInput");
    await expect(Registro.deploy([ente.address, ente.address])).to.be.revertedWithCustomError(Registro, "InvalidInput");
  });

  describe("RF1: registrazione di un emittente", () => {
    it("l'ente registra un emittente con DID, chiave e account", async () => {
      const { registro, ente, emittente } = await installa();
      await expect(registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address))
        .to.emit(registro, "IssuerAccredited")
        .withArgs(ethers.keccak256(ethers.toUtf8Bytes(DID)), DID, emittente.address, ente.address);
      expect(await registro.isAccredited(DID)).to.equal(true);
      const e = await registro.getIssuer(DID);
      expect(e.name).to.equal("Università");
      expect(e.publicKeyJwk).to.equal(JWK);
      expect(e.account).to.equal(emittente.address);
      expect(e.accreditedBy).to.equal(ente.address);
      expect(e.revokedAt).to.equal(0n);
      expect(await registro.didOfAccount(emittente.address)).to.equal(DID);
      expect(await registro.issuerCount()).to.equal(1n);
    });

    it("rifiuta un emittente già accreditato", async () => {
      const { registro, ente, emittente } = await installa();
      await registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address);
      await expect(registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address)).to.be.revertedWithCustomError(
        registro,
        "AlreadyAccredited",
      );
    });

    it("rifiuta un account già usato da un altro emittente attivo", async () => {
      const { registro, ente, emittente } = await installa();
      await registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address);
      await expect(
        registro.connect(ente).registerIssuer("did:web:altro.example", "Altro", JWK, emittente.address),
      ).to.be.revertedWithCustomError(registro, "AccountInUse");
    });

    it("rifiuta dati mancanti", async () => {
      const { registro, ente, emittente } = await installa();
      await expect(registro.connect(ente).registerIssuer("", "X", JWK, emittente.address)).to.be.revertedWithCustomError(registro, "InvalidInput");
      await expect(registro.connect(ente).registerIssuer(DID, "X", "", emittente.address)).to.be.revertedWithCustomError(registro, "InvalidInput");
      await expect(registro.connect(ente).registerIssuer(DID, "X", JWK, ethers.ZeroAddress)).to.be.revertedWithCustomError(registro, "InvalidInput");
    });
  });

  describe("RNF1: solo gli enti registrati modificano il registro", () => {
    it("rifiuta la registrazione da un indirizzo non autorizzato", async () => {
      const { registro, estraneo, emittente } = await installa();
      await expect(registro.connect(estraneo).registerIssuer(DID, "Falsa", JWK, emittente.address))
        .to.be.revertedWithCustomError(registro, "NotAccreditationBody")
        .withArgs(estraneo.address);
    });

    it("rifiuta l'auto-registrazione di un emittente", async () => {
      const { registro, emittente } = await installa();
      await expect(registro.connect(emittente).registerIssuer(DID, "Io", JWK, emittente.address)).to.be.revertedWithCustomError(
        registro,
        "NotAccreditationBody",
      );
    });

    it("rifiuta la revoca da un indirizzo non autorizzato", async () => {
      const { registro, ente, estraneo, emittente } = await installa();
      await registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address);
      await expect(registro.connect(estraneo).revokeAccreditation(DID)).to.be.revertedWithCustomError(registro, "NotAccreditationBody");
      expect(await registro.isAccredited(DID)).to.equal(true);
    });
  });

  describe("RF2: revoca di un accreditamento", () => {
    it("l'ente revoca un accreditamento che ha concesso", async () => {
      const { registro, ente, emittente } = await installa();
      await registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address);
      await expect(registro.connect(ente).revokeAccreditation(DID)).to.emit(registro, "AccreditationRevoked");
      expect(await registro.isAccredited(DID)).to.equal(false);
      expect((await registro.getIssuer(DID)).revokedAt).to.be.greaterThan(0n);
    });

    it("un altro ente non può revocare un accreditamento che non ha concesso", async () => {
      const { registro, ente, altroEnte, emittente } = await installa();
      await registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address);
      await expect(registro.connect(altroEnte).revokeAccreditation(DID))
        .to.be.revertedWithCustomError(registro, "NotGrantor")
        .withArgs(altroEnte.address, ente.address);
    });

    it("rifiuta la revoca di un emittente sconosciuto o già revocato", async () => {
      const { registro, ente, emittente } = await installa();
      await expect(registro.connect(ente).revokeAccreditation(DID)).to.be.revertedWithCustomError(registro, "UnknownIssuer");
      await registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address);
      await registro.connect(ente).revokeAccreditation(DID);
      await expect(registro.connect(ente).revokeAccreditation(DID)).to.be.revertedWithCustomError(registro, "AlreadyRevoked");
    });

    it("un emittente revocato può essere accreditato di nuovo", async () => {
      const { registro, ente, altroEnte, emittente } = await installa();
      await registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address);
      await registro.connect(ente).revokeAccreditation(DID);
      await registro.connect(altroEnte).registerIssuer(DID, "Università", JWK, emittente.address);
      expect(await registro.isAccredited(DID)).to.equal(true);
      expect((await registro.getIssuer(DID)).accreditedBy).to.equal(altroEnte.address);
      expect(await registro.issuerCount()).to.equal(1n);
    });
  });

  describe("RNF13: sulla catena solo dati degli emittenti", () => {
    it("l'evento di registrazione contiene solo DID e indirizzi", async () => {
      const { registro, ente, emittente } = await installa();
      const tx = await registro.connect(ente).registerIssuer(DID, "Università", JWK, emittente.address);
      const ricevuta = await tx.wait();
      const evento = registro.interface.parseLog(ricevuta!.logs[0])!;
      expect(Object.keys(evento.args.toObject())).to.deep.equal(["didHash", "did", "account", "accreditedBy"]);
    });
  });

  it("getIssuer rifiuta un DID mai registrato", async () => {
    const { registro } = await installa();
    await expect(registro.getIssuer("did:web:nessuno.example")).to.be.revertedWithCustomError(registro, "UnknownIssuer");
  });
});
