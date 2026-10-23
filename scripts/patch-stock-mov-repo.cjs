const fs = require('fs');
const path = require('path');

const filePath = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/repository/StockMovementRepository.java');
let content = fs.readFileSync(filePath, 'utf8');

if (!content.includes('findByRefDocAndType')) {
  // Ensure List is imported
  if (!content.includes('import java.util.List;')) {
    content = content.replace('import org.springframework.stereotype.Repository;', "import java.util.List;\nimport org.springframework.stereotype.Repository;");
  }

  const marker = 'Page<StockMovement> findAllByOrderByCreatedAtDesc(Pageable pageable);';
  const additions = `Page<StockMovement> findAllByOrderByCreatedAtDesc(Pageable pageable);

    List<StockMovement> findByRefDocAndType(String refDoc, String type);
    boolean existsByRefDocAndType(String refDoc, String type);
    List<StockMovement> findByRefDoc(String refDoc);`;

  content = content.replace(marker, additions);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Successfully patched StockMovementRepository.java');
}
