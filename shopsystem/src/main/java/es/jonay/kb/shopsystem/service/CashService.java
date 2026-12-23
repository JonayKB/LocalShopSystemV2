package es.jonay.kb.shopsystem.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import es.jonay.kb.shopsystem.api.dto.CashDtos;
import es.jonay.kb.shopsystem.api.exceptions.ConflictException;
import es.jonay.kb.shopsystem.model.entities.CashMovement;
import es.jonay.kb.shopsystem.model.entities.CashMovementType;
import es.jonay.kb.shopsystem.model.entities.CashSession;
import es.jonay.kb.shopsystem.model.entities.CashSessionStatus;
import es.jonay.kb.shopsystem.model.entities.PaymentMethod;
import es.jonay.kb.shopsystem.model.repository.ICashMovementRepository;
import es.jonay.kb.shopsystem.model.repository.ICashSessionRepository;
import es.jonay.kb.shopsystem.model.repository.ITradeRepository;

/**
 * Apertura y cierre de caja.
 *
 * Efectivo esperado = fondo + ventas - devoluciones - anulaciones + entradas - retiradas.
 *
 * Abrir la caja es opcional: sin caja abierta se puede vender igual, pero esas ventas no entran en
 * ningún cierre.
 */
@Service
public class CashService {

    private static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2);

    private final ICashSessionRepository sessions;
    private final ICashMovementRepository movements;
    private final ITradeRepository trades;

    public CashService(ICashSessionRepository sessions, ICashMovementRepository movements, ITradeRepository trades) {
        this.sessions = sessions;
        this.movements = movements;
        this.trades = trades;
    }

    /** Caja en la que entra (o de la que sale) el dinero de la operación en curso; null si no hay. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Long currentSessionId() {
        return sessions.findOpenForSale().map(CashSession::getId).orElse(null);
    }

    @Transactional(readOnly = true)
    public CashDtos.Status status() {
        CashDtos.Session open = sessions.findByStatus(CashSessionStatus.OPEN).map(this::toDto).orElse(null);
        BigDecimal suggested = sessions.findFirstByStatusOrderByIdDesc(CashSessionStatus.CLOSED)
                .map(CashSession::getNextFloat).orElse(null);
        return new CashDtos.Status(open, suggested);
    }

    @Transactional
    public CashDtos.Session open(CashDtos.OpenRequest request) {
        BigDecimal openingFloat = PricingService.money(request.openingFloat(), "El fondo inicial");
        if (sessions.findByStatus(CashSessionStatus.OPEN).isPresent()) {
            throw alreadyOpen();
        }
        CashSession s = new CashSession();
        s.setOpenedAt(Instant.now());
        s.setOpenedBy(InventoryService.currentUser());
        s.setOpeningFloat(openingFloat);
        try {
            return toDto(sessions.saveAndFlush(s));
        } catch (DataIntegrityViolationException e) { // dos aperturas a la vez: la frena el índice único
            throw alreadyOpen();
        }
    }

    private static ConflictException alreadyOpen() {
        return new ConflictException("La caja ya está abierta");
    }

    @Transactional
    public CashDtos.Session addMovement(CashDtos.MovementRequest request) {
        CashMovementType type;
        try {
            type = CashMovementType.valueOf(request.type() == null ? "" : request.type().trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("El movimiento debe ser una entrada (IN) o una retirada (OUT)");
        }
        BigDecimal amount = PricingService.money(request.amount(), "El importe");
        if (amount.signum() == 0) {
            throw new IllegalArgumentException("El importe debe ser mayor que 0");
        }
        String reason = text(request.reason(), 255);
        if (reason == null) {
            throw new IllegalArgumentException("Indica el motivo");
        }
        CashSession s = lockOpen();
        movements.save(new CashMovement(s.getId(), type, amount, reason, Instant.now(), InventoryService.currentUser()));
        return toDto(s);
    }

    @Transactional
    public CashDtos.Session close(CashDtos.CloseRequest request) {
        BigDecimal countedCash = PricingService.money(request.countedCash(), "El efectivo contado");
        BigDecimal countedCard = request.countedCard() == null ? null
                : PricingService.money(request.countedCard(), "El total del datáfono");
        BigDecimal nextFloat = request.nextFloat() == null ? null
                : PricingService.money(request.nextFloat(), "El fondo para la próxima apertura");
        if (nextFloat != null && nextFloat.compareTo(countedCash) > 0) {
            throw new IllegalArgumentException("No puedes dejar en el cajón más de lo que has contado");
        }
        CashSession s = lockOpen(); // a partir de aquí no entra ninguna venta en esta caja
        Totals t = totals(s);
        s.setSalesCount(t.salesCount);
        s.setCashSales(t.sales[0]);
        s.setCardSales(t.sales[1]);
        s.setCashRefunds(t.refunds[0]);
        s.setCardRefunds(t.refunds[1]);
        s.setCashCancelled(t.cancelled[0]);
        s.setCardCancelled(t.cancelled[1]);
        s.setMovementsIn(t.in);
        s.setMovementsOut(t.out);
        s.setExpectedCash(t.expectedCash);
        s.setExpectedCard(t.expectedCard);
        s.setCountedCash(countedCash);
        s.setCountedCard(countedCard);
        s.setNextFloat(nextFloat);
        s.setNote(text(request.note(), 500));
        s.setClosedAt(Instant.now());
        s.setClosedBy(InventoryService.currentUser());
        s.setStatus(CashSessionStatus.CLOSED);
        return toDto(sessions.saveAndFlush(s));
    }

    @Transactional(readOnly = true)
    public Page<CashDtos.Session> history(int page, int size) {
        return sessions.findAllByOrderByIdDesc(PageRequest.of(Math.max(0, page), Math.max(1, Math.min(size, 100))))
                .map(this::toDto);
    }

    @Transactional(readOnly = true)
    public CashDtos.Session find(Long id) {
        return sessions.findById(id).map(this::toDto)
                .orElseThrow(() -> new NoSuchElementException("Caja no encontrada: " + id));
    }

    private CashSession lockOpen() {
        return sessions.findOpenForUpdate().orElseThrow(() -> new ConflictException("La caja no está abierta"));
    }

    // ------------------------------------------------------------------ totales

    /** Posición 0 = efectivo, 1 = tarjeta. */
    private static final class Totals {
        int salesCount;
        final BigDecimal[] sales = { ZERO, ZERO };
        final BigDecimal[] refunds = { ZERO, ZERO };
        final BigDecimal[] cancelled = { ZERO, ZERO };
        BigDecimal in = ZERO;
        BigDecimal out = ZERO;
        BigDecimal expectedCash;
        BigDecimal expectedCard;
    }

    private Totals totals(CashSession s) {
        Totals t = new Totals();
        for (Object[] r : trades.sessionTotals(s.getId())) {
            int i = index(r[0]);
            BigDecimal amount = (BigDecimal) r[3];
            if ((Boolean) r[1]) {
                t.refunds[i] = t.refunds[i].subtract(amount); // en la base de datos van en negativo
            } else {
                t.sales[i] = t.sales[i].add(amount);
                t.salesCount += ((Number) r[2]).intValue();
            }
        }
        for (Object[] r : trades.sessionCancelled(s.getId())) {
            int i = index(r[0]);
            t.cancelled[i] = t.cancelled[i].add((BigDecimal) r[1]);
        }
        for (CashMovement m : movements.findBySessionIdOrderByIdAsc(s.getId())) {
            if (m.getType() == CashMovementType.IN) {
                t.in = t.in.add(m.getAmount());
            } else {
                t.out = t.out.add(m.getAmount());
            }
        }
        t.expectedCash = s.getOpeningFloat().add(net(t, 0)).add(t.in).subtract(t.out);
        t.expectedCard = net(t, 1);
        return t;
    }

    private static BigDecimal net(Totals t, int i) {
        return t.sales[i].subtract(t.refunds[i]).subtract(t.cancelled[i]);
    }

    private static int index(Object paymentMethod) {
        return paymentMethod == PaymentMethod.CARD ? 1 : 0;
    }

    /** Abierta: totales al momento. Cerrada: los que se guardaron al cerrar. */
    private CashDtos.Session toDto(CashSession s) {
        List<CashDtos.Movement> moves = movements.findBySessionIdOrderByIdAsc(s.getId()).stream()
                .map(CashDtos.Movement::of).toList();
        if (s.getStatus() == CashSessionStatus.OPEN) {
            Totals t = totals(s);
            return new CashDtos.Session(s.getId(), s.getStatus().name(), s.getOpenedAt(), s.getOpenedBy(),
                    s.getOpeningFloat(), null, null, t.salesCount, t.sales[0], t.sales[1], t.refunds[0], t.refunds[1],
                    t.cancelled[0], t.cancelled[1], t.in, t.out, t.expectedCash, null, null, t.expectedCard, null, null,
                    null, null, moves);
        }
        return new CashDtos.Session(s.getId(), s.getStatus().name(), s.getOpenedAt(), s.getOpenedBy(),
                s.getOpeningFloat(), s.getClosedAt(), s.getClosedBy(), s.getSalesCount(), s.getCashSales(),
                s.getCardSales(), s.getCashRefunds(), s.getCardRefunds(), s.getCashCancelled(), s.getCardCancelled(),
                s.getMovementsIn(), s.getMovementsOut(), s.getExpectedCash(), s.getCountedCash(),
                s.getCountedCash().subtract(s.getExpectedCash()), s.getExpectedCard(), s.getCountedCard(),
                s.getCountedCard() == null ? null : s.getCountedCard().subtract(s.getExpectedCard()), s.getNextFloat(),
                s.getNote(), moves);
    }

    static String euros(BigDecimal v) {
        return v.setScale(2, java.math.RoundingMode.HALF_UP).toPlainString().replace('.', ',') + " €";
    }

    static String text(String s, int max) {
        if (s == null || s.isBlank()) {
            return null;
        }
        String t = s.trim();
        return t.length() > max ? t.substring(0, max) : t;
    }
}
