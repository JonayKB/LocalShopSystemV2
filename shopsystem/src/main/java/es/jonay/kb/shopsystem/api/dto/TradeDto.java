package es.jonay.kb.shopsystem.api.dto;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Objects;

public class TradeDto {
    private Long id;
    private List<ItemDto> items;
    private Date date;

    private String series;
    private Long number;
    /** Número legible, p. ej. "T-000123". Null en ventas anteriores a Verifactu. */
    private String invoiceNumber;
    /** ISSUED o CANCELLED. */
    private String status;
    /** CASH o CARD. */
    private String paymentMethod;
    private Date cancelledAt;
    private String cancellationReason;
    private List<TradeLineDto> lines = new ArrayList<>();
    private BigDecimal totalBase;
    private BigDecimal totalTax;
    private BigDecimal total;

    private BigDecimal discountTotal;
    /** Si es una devolución: venta que se devuelve (id y número legible) y motivo. */
    private Long refundOfId;
    private String refundOfNumber;
    private String refundReason;
    /** Importe ya devuelto de esta venta (positivo; 0 si no hay devoluciones). */
    private BigDecimal refundedTotal = BigDecimal.ZERO;
    /** true si esta respuesta es la de un cobro repetido: la venta ya estaba guardada. */
    private boolean replayed;

    /** Estado de envío a la AEAT del último registro de la venta: PENDING, ACCEPTED, ACCEPTED_WITH_ERRORS o REJECTED. Null si no hay registro. */
    private String verifactuStatus;
    /** URL que lleva el QR tributario del ticket. Null si VERI*FACTU está desactivado o no hay alta. */
    private String verifactuQrUrl;

    public TradeDto() {
    }

    public TradeDto(Long id, List<ItemDto> items, Date date) {
        this.id = id;
        this.items = items;
        this.date = date;
    }

    public TradeDto(List<ItemDto> items, Date date) {
        this.items = items;
        this.date = date;
    }

    public Long getId() {
        return this.id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public List<ItemDto> getItems() {
        return this.items;
    }

    public void setItems(List<ItemDto> items) {
        this.items = items;
    }

    public Date getDate() {
        return this.date;
    }

    public void setDate(Date date) {
        this.date = date;
    }

    public String getSeries() {
        return series;
    }

    public void setSeries(String series) {
        this.series = series;
    }

    public Long getNumber() {
        return number;
    }

    public void setNumber(Long number) {
        this.number = number;
    }

    public String getInvoiceNumber() {
        return invoiceNumber;
    }

    public void setInvoiceNumber(String invoiceNumber) {
        this.invoiceNumber = invoiceNumber;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getPaymentMethod() {
        return paymentMethod;
    }

    public void setPaymentMethod(String paymentMethod) {
        this.paymentMethod = paymentMethod;
    }

    public Date getCancelledAt() {
        return cancelledAt;
    }

    public void setCancelledAt(Date cancelledAt) {
        this.cancelledAt = cancelledAt;
    }

    public String getCancellationReason() {
        return cancellationReason;
    }

    public void setCancellationReason(String cancellationReason) {
        this.cancellationReason = cancellationReason;
    }

    public List<TradeLineDto> getLines() {
        return lines;
    }

    public void setLines(List<TradeLineDto> lines) {
        this.lines = lines;
    }

    public BigDecimal getTotalBase() {
        return totalBase;
    }

    public void setTotalBase(BigDecimal totalBase) {
        this.totalBase = totalBase;
    }

    public BigDecimal getTotalTax() {
        return totalTax;
    }

    public void setTotalTax(BigDecimal totalTax) {
        this.totalTax = totalTax;
    }

    public BigDecimal getTotal() {
        return total;
    }

    public void setTotal(BigDecimal total) {
        this.total = total;
    }

    public String getVerifactuStatus() {
        return verifactuStatus;
    }

    public void setVerifactuStatus(String verifactuStatus) {
        this.verifactuStatus = verifactuStatus;
    }

    public String getVerifactuQrUrl() {
        return verifactuQrUrl;
    }

    public void setVerifactuQrUrl(String verifactuQrUrl) {
        this.verifactuQrUrl = verifactuQrUrl;
    }

    public BigDecimal getDiscountTotal() {
        return discountTotal;
    }

    public void setDiscountTotal(BigDecimal discountTotal) {
        this.discountTotal = discountTotal;
    }

    public Long getRefundOfId() {
        return refundOfId;
    }

    public void setRefundOfId(Long refundOfId) {
        this.refundOfId = refundOfId;
    }

    public String getRefundOfNumber() {
        return refundOfNumber;
    }

    public void setRefundOfNumber(String refundOfNumber) {
        this.refundOfNumber = refundOfNumber;
    }

    public String getRefundReason() {
        return refundReason;
    }

    public void setRefundReason(String refundReason) {
        this.refundReason = refundReason;
    }

    public BigDecimal getRefundedTotal() {
        return refundedTotal;
    }

    public void setRefundedTotal(BigDecimal refundedTotal) {
        this.refundedTotal = refundedTotal;
    }

    public boolean isReplayed() {
        return replayed;
    }

    public void setReplayed(boolean replayed) {
        this.replayed = replayed;
    }

    @Override
    public boolean equals(Object o) {
        if (o == this)
            return true;
        if (!(o instanceof TradeDto)) {
            return false;
        }
        TradeDto trade = (TradeDto) o;
        return Objects.equals(id, trade.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }

    @Override
    public String toString() {
        return "{" +
                " id='" + getId() + "'" +
                ", items='" + getItems() + "'" +
                ", items='" + getDate() + "'" +
                "}";
    }

}
