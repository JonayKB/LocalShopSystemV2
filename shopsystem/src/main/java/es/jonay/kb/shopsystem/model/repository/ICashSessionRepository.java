package es.jonay.kb.shopsystem.model.repository;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import es.jonay.kb.shopsystem.model.entities.CashSession;
import es.jonay.kb.shopsystem.model.entities.CashSessionStatus;
import jakarta.persistence.LockModeType;

@Repository
public interface ICashSessionRepository extends JpaRepository<CashSession, Long> {

    Optional<CashSession> findByStatus(CashSessionStatus status);

    /**
     * Caja abierta, compartida con otras ventas pero bloqueada para el cierre: la venta en curso
     * termina antes de que se calculen los totales, y ninguna se queda fuera.
     */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("SELECT s FROM CashSession s WHERE s.openKey = 1")
    Optional<CashSession> findOpenForSale();

    /** Caja abierta en exclusiva: el cierre espera a las ventas en curso y frena las siguientes. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM CashSession s WHERE s.openKey = 1")
    Optional<CashSession> findOpenForUpdate();

    Optional<CashSession> findFirstByStatusOrderByIdDesc(CashSessionStatus status);

    Page<CashSession> findAllByOrderByIdDesc(Pageable pageable);
}
