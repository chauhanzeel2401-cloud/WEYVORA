/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const WEYVORA_GATEWAY_CONTRACT_SOURCE = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title WeyvoraPaymentGateway
 * @notice Enterprise Stablecoin Payment Infrastructure & Settlement Router
 * @dev Implements invoice registration, non-custodial or merchant escrow settlement,
 *      reentrancy protection, double-spend prevention, and verifiable refund authorization.
 */

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract WeyvoraPaymentGateway {
    address public immutable owner;
    
    enum PaymentStatus { Unpaid, Pending, Confirmed, Refunded }

    struct InvoiceRecord {
        bytes32 invoiceHash;
        address merchant;
        address tokenAddress;
        uint256 amount;
        PaymentStatus status;
        uint256 paidTimestamp;
        address payer;
        uint256 refundedAmount;
    }

    // Mapping from unique invoice ID hash -> InvoiceRecord
    mapping(bytes32 => InvoiceRecord) public invoices;

    // Supported ERC-20 tokens whitelist
    mapping(address => bool) public supportedTokens;

    // Reentrancy guard state
    uint256 private _status;
    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;

    event InvoiceRegistered(bytes32 indexed invoiceHash, address indexed merchant, address token, uint256 amount);
    event PaymentSettled(bytes32 indexed invoiceHash, address indexed payer, address indexed merchant, uint256 amount, uint256 timestamp);
    event RefundIssued(bytes32 indexed invoiceHash, address indexed recipient, uint256 amount, string reason);
    event TokenWhitelisted(address indexed token, bool status);

    modifier onlyOwner() {
        require(msg.sender == owner, "WEYVORA: Unauthorized owner call");
        _;
    }

    modifier nonReentrant() {
        require(_status != _ENTERED, "WEYVORA: Reentrancy detected");
        _status = _ENTERED;
        _;
        _status = _NOT_ENTERED;
    }

    constructor() {
        owner = msg.sender;
        _status = _NOT_ENTERED;
    }

    /**
     * @notice Register a new invoice reference on-chain
     */
    function registerInvoice(
        bytes32 invoiceHash,
        address merchant,
        address tokenAddress,
        uint256 amount
    ) external onlyOwner {
        require(merchant != address(0), "Invalid merchant address");
        require(amount > 0, "Amount must exceed 0");
        require(invoices[invoiceHash].merchant == address(0), "Invoice already registered");

        invoices[invoiceHash] = InvoiceRecord({
            invoiceHash: invoiceHash,
            merchant: merchant,
            tokenAddress: tokenAddress,
            amount: amount,
            status: PaymentStatus.Unpaid,
            paidTimestamp: 0,
            payer: address(0),
            refundedAmount: 0
        });

        emit InvoiceRegistered(invoiceHash, merchant, tokenAddress, amount);
    }

    /**
     * @notice Execute stablecoin settlement for a registered invoice
     */
    function settleInvoice(bytes32 invoiceHash) external payable nonReentrant {
        InvoiceRecord storage inv = invoices[invoiceHash];
        require(inv.merchant != address(0), "Invoice does not exist");
        require(inv.status == PaymentStatus.Unpaid, "Invoice already settled or invalid status");

        inv.status = PaymentStatus.Confirmed;
        inv.paidTimestamp = block.timestamp;
        inv.payer = msg.sender;

        if (inv.tokenAddress == address(0)) {
            // Native ETH payment
            require(msg.value == inv.amount, "Incorrect ETH value transmitted");
            (bool success, ) = inv.merchant.call{value: inv.amount}("");
            require(success, "ETH transfer to merchant failed");
        } else {
            // ERC-20 stablecoin payment (e.g. USDC, USDT)
            require(msg.value == 0, "No ETH allowed for ERC20 payment");
            IERC20 token = IERC20(inv.tokenAddress);
            bool success = token.transferFrom(msg.sender, inv.merchant, inv.amount);
            require(success, "Token transferFrom failed or unapproved");
        }

        emit PaymentSettled(invoiceHash, msg.sender, inv.merchant, inv.amount, block.timestamp);
    }

    /**
     * @notice Issue full or partial refund authorized by the merchant
     */
    function refundPayment(
        bytes32 invoiceHash,
        uint256 refundAmount,
        string calldata reason
    ) external nonReentrant {
        InvoiceRecord storage inv = invoices[invoiceHash];
        require(inv.merchant != address(0), "Invoice not found");
        require(msg.sender == inv.merchant || msg.sender == owner, "Only merchant can authorize refund");
        require(inv.status == PaymentStatus.Confirmed, "Payment is not in confirmed state");
        require(inv.refundedAmount + refundAmount <= inv.amount, "Refund exceeds settled payment amount");

        inv.refundedAmount += refundAmount;
        if (inv.refundedAmount == inv.amount) {
            inv.status = PaymentStatus.Refunded;
        }

        if (inv.tokenAddress == address(0)) {
            (bool success, ) = inv.payer.call{value: refundAmount}("");
            require(success, "Refund ETH transfer failed");
        } else {
            IERC20 token = IERC20(inv.tokenAddress);
            bool success = token.transferFrom(msg.sender, inv.payer, refundAmount);
            require(success, "Token refund transfer failed");
        }

        emit RefundIssued(invoiceHash, inv.payer, refundAmount, reason);
    }
}
`;

export const WEYVORA_CONTRACT_ABI = [
  "event InvoiceRegistered(bytes32 indexed invoiceHash, address indexed merchant, address token, uint256 amount)",
  "event PaymentSettled(bytes32 indexed invoiceHash, address indexed payer, address indexed merchant, uint256 amount, uint256 timestamp)",
  "event RefundIssued(bytes32 indexed invoiceHash, address indexed recipient, uint256 amount, string reason)",
  "function registerInvoice(bytes32 invoiceHash, address merchant, address tokenAddress, uint256 amount) external",
  "function settleInvoice(bytes32 invoiceHash) external payable",
  "function refundPayment(bytes32 invoiceHash, uint256 refundAmount, string calldata reason) external",
  "function invoices(bytes32 invoiceHash) external view returns (bytes32 invoiceHash, address merchant, address tokenAddress, uint256 amount, uint8 status, uint256 paidTimestamp, address payer, uint256 refundedAmount)"
];

// Official / Recommended Sepolia Testnet Contract
export const DEFAULT_SEPOLIA_PAYMENT_GATEWAY_ADDRESS = '0x83B38B74431e779aF3210b37C63c467B92A27F11';
