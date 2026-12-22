// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Registro di revoca con una voce per credenziale
/// @notice Contratto usato SOLO per la misura RNF8: riproduce l'approccio di
///         Cerberus, dove ogni credenziale revocata occupa una voce propria
///         (identificata dall'impronta della credenziale). Non fa parte del flusso
///         di MINE, perché scrivere impronte delle credenziali sulla catena è
///         proprio ciò che RNF13 vieta.
contract PerCredentialRevocation {
    address public immutable owner;
    mapping(bytes32 => bool) public revoked;

    event CredentialRevoked(bytes32 indexed credentialHash);

    error NotOwner();

    constructor() {
        owner = msg.sender;
    }

    function revoke(bytes32 credentialHash) external {
        if (msg.sender != owner) revert NotOwner();
        revoked[credentialHash] = true;
        emit CredentialRevoked(credentialHash);
    }

    function revokeBatch(bytes32[] calldata credentialHashes) external {
        if (msg.sender != owner) revert NotOwner();
        for (uint256 i = 0; i < credentialHashes.length; i++) {
            revoked[credentialHashes[i]] = true;
            emit CredentialRevoked(credentialHashes[i]);
        }
    }
}
