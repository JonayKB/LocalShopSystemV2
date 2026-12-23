package es.jonay.kb.shopsystem.model.repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Date;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import es.jonay.kb.shopsystem.model.entities.Trade;
import es.jonay.kb.shopsystem.model.entities.TradeStatus;
import jakarta.persistence.LockModeType;

@Repository
public interface ITradeRepository extends JpaRepository<Trade, Long> {
    List<Trade> findAll();

    Optional<Trade> findById(Long id);

    Trade save(Trade entity);

    @Query("SELECT t FROM Trade t WHERE t.date >= :startDate AND t.date < :endDate "
            + "AND t.status = es.jonay.kb.shopsystem.model.entities.TradeStatus.ISSUED")
    List<Trade> findAllTradesInRange(@Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate);

    Page<Trade> findAll(Pageable pageable);

    Optional<Trade> findByClientRequestId(String clientRequestId);

    /** Bloquea la venta: dos devoluciones (o una devolución y una anulación) a la vez no se pisan. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM Trade t WHERE t.id = :id")
    Optional<Trade> findByIdForUpdate(@Param("id") Long id);

    boolean existsByRefundOfIdAndStatus(Long refundOfId, TradeStatus status);

    /** Lo ya devuelto de cada línea: [refundOfLineId, unidades, importe, base] (en negativo). */
    @Query("""
            SELECT l.refundOfLineId, SUM(l.quantity), SUM(l.lineTotal), SUM(l.taxBase)
            FROM TradeLine l JOIN l.trade t
            WHERE t.refundOf.id IN :tradeIds
              AND t.status = es.jonay.kb.shopsystem.model.entities.TradeStatus.ISSUED
            GROUP BY l.refundOfLineId
            """)
    List<Object[]> refundedByLine(@Param("tradeIds") Collection<Long> tradeIds);

    /**
     * Buscador de ventas. Todos los filtros son opcionales (null). {@code text} es un patrón LIKE
     * (escape '!') sobre el nombre de los productos vendidos, sin distinguir mayúsculas ni acentos;
     * {@code number}, un número de ticket o un código de barras.
     */
    @Query("""
            SELECT t FROM Trade t
            WHERE (:from IS NULL OR t.date >= :from)
              AND (:to IS NULL OR t.date < :to)
              AND (:series IS NULL OR t.series = :series)
              AND (:text IS NULL
                   OR t.number = :number
                   OR (t.number IS NULL AND t.id = :number)
                   OR (:series IS NULL AND EXISTS (SELECT 1 FROM TradeLine l WHERE l.trade = t
                        AND (l.description LIKE :text ESCAPE '!' OR l.itemId = :number))))
            """)
    Page<Trade> search(@Param("from") Date from, @Param("to") Date to, @Param("text") String text,
            @Param("series") String series, @Param("number") Long number, Pageable pageable);

    /** Ventas y devoluciones cobradas en una caja: [forma de pago, es devolución, nº, importe]. */
    @Query("""
            SELECT t.paymentMethod, CASE WHEN t.refundOf IS NULL THEN false ELSE true END, COUNT(t), SUM(t.total)
            FROM Trade t WHERE t.cashSessionId = :sessionId
            GROUP BY t.paymentMethod, CASE WHEN t.refundOf IS NULL THEN false ELSE true END
            """)
    List<Object[]> sessionTotals(@Param("sessionId") Long sessionId);

    /** Dinero que salió de una caja por anular ventas (de esa caja o de otra anterior). */
    @Query("""
            SELECT t.paymentMethod, SUM(t.total) FROM Trade t
            WHERE t.cancelSessionId = :sessionId GROUP BY t.paymentMethod
            """)
    List<Object[]> sessionCancelled(@Param("sessionId") Long sessionId);

}
