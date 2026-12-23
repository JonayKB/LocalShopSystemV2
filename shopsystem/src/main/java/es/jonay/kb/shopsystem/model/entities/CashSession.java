package es.jonay.kb.shopsystem.model.entities;

import java.math.BigDecimal;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Caja: de la apertura (fondo inicial) al cierre (recuento). Solo puede haber una abierta. Los
 * importes se rellenan al cerrar y ya no cambian.
 */
@Entity
@Table(name = "cash_sessions")
public class CashSession {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private CashSessionStatus status = CashSessionStatus.OPEN;

    /** 1 si está abierta y null si no (la calcula MySQL): su índice único impide abrir dos. */
    @Column(name = "open_key", insertable = false, updatable = false)
    private Integer openKey;

    @Column(name = "opened_at", nullable = false)
    private Instant openedAt;

    @Column(name = "opened_by")
    private String openedBy;

    @Column(name = "opening_float", nullable = false, precision = 12, scale = 2)
    private BigDecimal openingFloat;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "closed_by")
    private String closedBy;

    @Column(name = "sales_count")
    private Integer salesCount;

    @Column(name = "cash_sales", precision = 12, scale = 2)
    private BigDecimal cashSales;

    @Column(name = "card_sales", precision = 12, scale = 2)
    private BigDecimal cardSales;

    @Column(name = "cash_refunds", precision = 12, scale = 2)
    private BigDecimal cashRefunds;

    @Column(name = "card_refunds", precision = 12, scale = 2)
    private BigDecimal cardRefunds;

    @Column(name = "cash_cancelled", precision = 12, scale = 2)
    private BigDecimal cashCancelled;

    @Column(name = "card_cancelled", precision = 12, scale = 2)
    private BigDecimal cardCancelled;

    @Column(name = "movements_in", precision = 12, scale = 2)
    private BigDecimal movementsIn;

    @Column(name = "movements_out", precision = 12, scale = 2)
    private BigDecimal movementsOut;

    @Column(name = "expected_cash", precision = 12, scale = 2)
    private BigDecimal expectedCash;

    @Column(name = "counted_cash", precision = 12, scale = 2)
    private BigDecimal countedCash;

    @Column(name = "expected_card", precision = 12, scale = 2)
    private BigDecimal expectedCard;

    @Column(name = "counted_card", precision = 12, scale = 2)
    private BigDecimal countedCard;

    @Column(name = "next_float", precision = 12, scale = 2)
    private BigDecimal nextFloat;

    @Column(length = 500)
    private String note;

    public Long getId() {
        return id;
    }

    public CashSessionStatus getStatus() {
        return status;
    }

    public void setStatus(CashSessionStatus status) {
        this.status = status;
    }

    public Instant getOpenedAt() {
        return openedAt;
    }

    public void setOpenedAt(Instant openedAt) {
        this.openedAt = openedAt;
    }

    public String getOpenedBy() {
        return openedBy;
    }

    public void setOpenedBy(String openedBy) {
        this.openedBy = openedBy;
    }

    public BigDecimal getOpeningFloat() {
        return openingFloat;
    }

    public void setOpeningFloat(BigDecimal openingFloat) {
        this.openingFloat = openingFloat;
    }

    public Instant getClosedAt() {
        return closedAt;
    }

    public void setClosedAt(Instant closedAt) {
        this.closedAt = closedAt;
    }

    public String getClosedBy() {
        return closedBy;
    }

    public void setClosedBy(String closedBy) {
        this.closedBy = closedBy;
    }

    public Integer getSalesCount() {
        return salesCount;
    }

    public void setSalesCount(Integer salesCount) {
        this.salesCount = salesCount;
    }

    public BigDecimal getCashSales() {
        return cashSales;
    }

    public void setCashSales(BigDecimal cashSales) {
        this.cashSales = cashSales;
    }

    public BigDecimal getCardSales() {
        return cardSales;
    }

    public void setCardSales(BigDecimal cardSales) {
        this.cardSales = cardSales;
    }

    public BigDecimal getCashRefunds() {
        return cashRefunds;
    }

    public void setCashRefunds(BigDecimal cashRefunds) {
        this.cashRefunds = cashRefunds;
    }

    public BigDecimal getCardRefunds() {
        return cardRefunds;
    }

    public void setCardRefunds(BigDecimal cardRefunds) {
        this.cardRefunds = cardRefunds;
    }

    public BigDecimal getCashCancelled() {
        return cashCancelled;
    }

    public void setCashCancelled(BigDecimal cashCancelled) {
        this.cashCancelled = cashCancelled;
    }

    public BigDecimal getCardCancelled() {
        return cardCancelled;
    }

    public void setCardCancelled(BigDecimal cardCancelled) {
        this.cardCancelled = cardCancelled;
    }

    public BigDecimal getMovementsIn() {
        return movementsIn;
    }

    public void setMovementsIn(BigDecimal movementsIn) {
        this.movementsIn = movementsIn;
    }

    public BigDecimal getMovementsOut() {
        return movementsOut;
    }

    public void setMovementsOut(BigDecimal movementsOut) {
        this.movementsOut = movementsOut;
    }

    public BigDecimal getExpectedCash() {
        return expectedCash;
    }

    public void setExpectedCash(BigDecimal expectedCash) {
        this.expectedCash = expectedCash;
    }

    public BigDecimal getCountedCash() {
        return countedCash;
    }

    public void setCountedCash(BigDecimal countedCash) {
        this.countedCash = countedCash;
    }

    public BigDecimal getExpectedCard() {
        return expectedCard;
    }

    public void setExpectedCard(BigDecimal expectedCard) {
        this.expectedCard = expectedCard;
    }

    public BigDecimal getCountedCard() {
        return countedCard;
    }

    public void setCountedCard(BigDecimal countedCard) {
        this.countedCard = countedCard;
    }

    public BigDecimal getNextFloat() {
        return nextFloat;
    }

    public void setNextFloat(BigDecimal nextFloat) {
        this.nextFloat = nextFloat;
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
    }
}
