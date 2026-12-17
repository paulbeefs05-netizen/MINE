// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Liste di stato a bitstring di MINE
/// @notice Ogni emittente crea le proprie liste di stato, secondo il modello della
///         W3C Bitstring Status List: ogni credenziale riceve una posizione nella
///         lista e il bit in quella posizione vale 1 se la credenziale è revocata.
///         La revoca è definitiva (RF8); solo chi ha creato la lista può
///         modificarla (RNF2); ogni lista ha almeno 2^17 posizioni (RNF6).
///         Il contratto, di proposito, non permette di leggere una sola posizione:
///         chi verifica scarica l'intera lista con getWords e controlla il bit in
///         locale, così il nodo a cui si collega non vede quale posizione gli
///         interessa. La dimensione minima (RNF6) serve proprio a questo.
/// @dev Sospensione e riattivazione (RF6, RF7) sono sviluppi futuri: richiederanno
///      liste con statusPurpose "suspension", i cui bit possono tornare a 0.
contract StatusListRegistry {
    uint256 public constant MIN_SIZE = 131072; // 2^17, minimo della W3C Bitstring Status List

    struct StatusList {
        address owner;
        uint256 size; // numero di posizioni (multiplo di 256)
    }

    uint256 public listCount;
    mapping(uint256 => StatusList) private _lists;
    mapping(uint256 => mapping(uint256 => uint256)) private _words; // lista => parola => 256 bit
    mapping(address => uint256[]) private _listsByOwner;

    event StatusListCreated(uint256 indexed listId, address indexed owner, uint256 size);
    event CredentialsRevoked(uint256 indexed listId, uint256 count);

    error ListTooSmall(uint256 size);
    error SizeNotMultipleOf256(uint256 size);
    error UnknownList(uint256 listId);
    error NotListOwner(address caller, address owner);
    error IndexOutOfRange(uint256 index, uint256 size);

    modifier onlyOwner(uint256 listId) {
        StatusList storage list = _lists[listId];
        if (list.owner == address(0)) revert UnknownList(listId);
        if (list.owner != msg.sender) revert NotListOwner(msg.sender, list.owner);
        _;
    }

    /// @notice Crea una nuova lista di stato con scopo "revocation".
    function createList(uint256 size) external returns (uint256 listId) {
        if (size < MIN_SIZE) revert ListTooSmall(size);
        if (size % 256 != 0) revert SizeNotMultipleOf256(size);
        listId = ++listCount;
        _lists[listId] = StatusList({owner: msg.sender, size: size});
        _listsByOwner[msg.sender].push(listId);
        emit StatusListCreated(listId, msg.sender, size);
    }

    /// @notice RF8: revoca definitivamente la credenziale nella posizione indicata.
    function revoke(uint256 listId, uint256 index) external onlyOwner(listId) {
        StatusList storage list = _lists[listId];
        if (index >= list.size) revert IndexOutOfRange(index, list.size);
        uint256 mask = uint256(1) << (index % 256);
        uint256 word = _words[listId][index / 256];
        if (word & mask == 0) _words[listId][index / 256] = word | mask;
        emit CredentialsRevoked(listId, 1);
    }

    /// @notice Revoca più credenziali in una sola transazione. Le posizioni nella
    ///         stessa parola da 256 bit vengono scritte una volta sola, per cui il
    ///         costo cresce con il numero di parole toccate e non di credenziali.
    ///         Conviene passare gli indici in ordine crescente.
    function revokeBatch(uint256 listId, uint256[] calldata indexes) external onlyOwner(listId) {
        uint256 size = _lists[listId].size;
        uint256 currentWord = type(uint256).max;
        uint256 value = 0;
        for (uint256 i = 0; i < indexes.length; i++) {
            uint256 index = indexes[i];
            if (index >= size) revert IndexOutOfRange(index, size);
            uint256 w = index / 256;
            if (w != currentWord) {
                if (currentWord != type(uint256).max) _words[listId][currentWord] = value;
                currentWord = w;
                value = _words[listId][w];
            }
            value |= uint256(1) << (index % 256);
        }
        if (currentWord != type(uint256).max) _words[listId][currentWord] = value;
        emit CredentialsRevoked(listId, indexes.length);
    }

    // ---------------------------------------------------------------- letture

    function getList(uint256 listId) external view returns (StatusList memory) {
        StatusList memory list = _lists[listId];
        if (list.owner == address(0)) revert UnknownList(listId);
        return list;
    }

    function listsOf(address owner) external view returns (uint256[] memory) {
        return _listsByOwner[owner];
    }

    /// @notice Restituisce `count` parole da 256 bit a partire da `fromWord`: è
    ///         l'unico modo di leggere i bit, una lista intera alla volta. La
    ///         posizione i sta nella parola i / 256, al bit i % 256.
    function getWords(uint256 listId, uint256 fromWord, uint256 count) external view returns (uint256[] memory words) {
        StatusList storage list = _lists[listId];
        if (list.owner == address(0)) revert UnknownList(listId);
        uint256 total = list.size / 256;
        if (fromWord >= total) return new uint256[](0);
        if (fromWord + count > total) count = total - fromWord;
        words = new uint256[](count);
        for (uint256 i = 0; i < count; i++) words[i] = _words[listId][fromWord + i];
    }
}
