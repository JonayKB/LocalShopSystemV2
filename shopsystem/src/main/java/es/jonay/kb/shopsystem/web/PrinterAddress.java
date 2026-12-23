package es.jonay.kb.shopsystem.web;

import jakarta.servlet.http.HttpServletRequest;

/** La impresora de tickets está en la misma IP desde la que se conecta la caja. */
final class PrinterAddress {

    static final int PORT = 63018;

    private PrinterAddress() {
    }

    static String ip(HttpServletRequest request) {
        String clientIp = request.getHeader("X-Forwarded-For");
        if (clientIp == null || clientIp.isEmpty()) {
            return request.getRemoteAddr();
        }
        return clientIp.split(",")[0].trim(); // el primero es el cliente original
    }
}
