const Topbar = () => {
  return (
    <div
      style={{
        minHeight: "75px",
        boxSizing: "border-box",
        background: "#ffffff",
        borderBottom: "1px solid #e5e7eb",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "16px",
        padding: "12px 24px",
        flexWrap: "wrap",

        position: "sticky",
        top: 0,
        zIndex: 999,
      }}
    >
      <input
        type="text"
        placeholder="Search Customers..."
        style={{
          flex: "1 1 260px",
          width: "100%",
          maxWidth: "380px",
          minWidth: 0,
          boxSizing: "border-box",
          padding: "12px 16px",
          border: "1px solid #d1d5db",
          borderRadius: "10px",
          outline: "none",
          fontSize: "15px",
        }}
      />

      <h3
        style={{
          margin: 0,
          flex: "0 1 auto",
          fontWeight: "600",
          fontSize: "20px",
          whiteSpace: "nowrap",
          color: "#111827",
        }}
      >
        VJC Invoice Dashboard
      </h3>
    </div>
  );
};

export default Topbar;