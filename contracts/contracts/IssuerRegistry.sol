// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Registro degli emittenti fidati di MINE
/// @notice Gli enti di accreditamento registrano gli emittenti (RF1) e possono
///         revocare gli accreditamenti che hanno concesso (RF2). Solo gli enti
///         registrati possono modificare il registro (RNF1).
/// @dev Nel prototipo gli enti di accreditamento sono fissati alla creazione del
///      contratto: l'ammissione di nuovi enti con voto (RF3) è uno sviluppo futuro.
///      Sulla catena finiscono solo identificativi e chiavi degli emittenti, che
///      sono organizzazioni, e nessun dato dei titolari (RNF13).
contract IssuerRegistry {
    struct Issuer {
        string did;           // identificativo decentralizzato dell'emittente
        string name;          // nome dell'organizzazione
        string publicKeyJwk;  // chiave pubblica di firma delle credenziali (JWK in JSON)
        address account;      // indirizzo che gestisce le liste di stato dell'emittente
        address accreditedBy; // ente che ha concesso l'accreditamento
        uint64 accreditedAt;
        uint64 revokedAt;     // 0 se l'accreditamento è attivo
    }

    mapping(address => bool) private _accreditationBodies;
    address[] private _bodyList;

    mapping(bytes32 => Issuer) private _issuers;      // hash del DID => emittente
    mapping(address => bytes32) private _didByAccount; // indirizzo => hash del DID
    bytes32[] private _didHashes;

    event IssuerAccredited(bytes32 indexed didHash, string did, address indexed account, address indexed accreditedBy);
    event AccreditationRevoked(bytes32 indexed didHash, string did, address indexed revokedBy);

    error NotAccreditationBody(address caller);
    error AlreadyAccredited(string did);
    error AccountInUse(address account);
    error UnknownIssuer(string did);
    error NotGrantor(address caller, address grantor);
    error AlreadyRevoked(string did);
    error InvalidInput();

    modifier onlyAccreditationBody() {
        if (!_accreditationBodies[msg.sender]) revert NotAccreditationBody(msg.sender);
        _;
    }

    constructor(address[] memory bodies) {
        if (bodies.length == 0) revert InvalidInput();
        for (uint256 i = 0; i < bodies.length; i++) {
            address body = bodies[i];
            if (body == address(0) || _accreditationBodies[body]) revert InvalidInput();
            _accreditationBodies[body] = true;
            _bodyList.push(body);
        }
    }

    /// @notice RF1: un ente di accreditamento registra un emittente.
    function registerIssuer(
        string calldata did,
        string calldata name,
        string calldata publicKeyJwk,
        address account
    ) external onlyAccreditationBody {
        if (bytes(did).length == 0 || bytes(publicKeyJwk).length == 0 || account == address(0)) {
            revert InvalidInput();
        }
        bytes32 h = keccak256(bytes(did));
        Issuer storage current = _issuers[h];
        bool known = current.accreditedAt != 0;
        if (known && current.revokedAt == 0) revert AlreadyAccredited(did);

        bytes32 owner = _didByAccount[account];
        if (owner != bytes32(0) && owner != h && _issuers[owner].revokedAt == 0) {
            revert AccountInUse(account);
        }
        if (known && current.account != account && _didByAccount[current.account] == h) {
            delete _didByAccount[current.account];
        }

        _issuers[h] = Issuer({
            did: did,
            name: name,
            publicKeyJwk: publicKeyJwk,
            account: account,
            accreditedBy: msg.sender,
            accreditedAt: uint64(block.timestamp),
            revokedAt: 0
        });
        _didByAccount[account] = h;
        if (!known) _didHashes.push(h);
        emit IssuerAccredited(h, did, account, msg.sender);
    }

    /// @notice RF2: l'ente revoca un accreditamento che ha concesso.
    function revokeAccreditation(string calldata did) external onlyAccreditationBody {
        bytes32 h = keccak256(bytes(did));
        Issuer storage issuer = _issuers[h];
        if (issuer.accreditedAt == 0) revert UnknownIssuer(did);
        if (issuer.revokedAt != 0) revert AlreadyRevoked(did);
        if (issuer.accreditedBy != msg.sender) revert NotGrantor(msg.sender, issuer.accreditedBy);
        issuer.revokedAt = uint64(block.timestamp);
        emit AccreditationRevoked(h, did, msg.sender);
    }

    // ---------------------------------------------------------------- letture

    function isAccreditationBody(address account) external view returns (bool) {
        return _accreditationBodies[account];
    }

    function accreditationBodies() external view returns (address[] memory) {
        return _bodyList;
    }

    function isAccredited(string calldata did) external view returns (bool) {
        Issuer storage issuer = _issuers[keccak256(bytes(did))];
        return issuer.accreditedAt != 0 && issuer.revokedAt == 0;
    }

    function getIssuer(string calldata did) external view returns (Issuer memory) {
        Issuer memory issuer = _issuers[keccak256(bytes(did))];
        if (issuer.accreditedAt == 0) revert UnknownIssuer(did);
        return issuer;
    }

    /// @notice Restituisce il DID gestito da un indirizzo, o una stringa vuota.
    function didOfAccount(address account) external view returns (string memory) {
        bytes32 h = _didByAccount[account];
        if (h == bytes32(0)) return "";
        return _issuers[h].did;
    }

    function issuerCount() external view returns (uint256) {
        return _didHashes.length;
    }

    function issuerAt(uint256 index) external view returns (Issuer memory) {
        return _issuers[_didHashes[index]];
    }
}
